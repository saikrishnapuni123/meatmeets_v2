import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
const request = require('supertest'); // has no installed types

// These tests erase their database. They use this one on the MONGO_URI server, never the app's own.
const TEST_DB = 'meatmeets_test';
process.env.JWT_ACCESS_SECRET = 'access';
process.env.JWT_REFRESH_SECRET = 'refresh';
process.env.RAZORPAY_KEY_ID = 'rzp_test_unit';
process.env.RAZORPAY_KEY_SECRET = 'unit_secret';
process.env.TWO_FACTOR_API_KEY = '';
process.env.TEST_PHONES = '+919000000001';
process.env.TEST_OTP = '482913';

const razorpayOrders: any[] = [];
jest.mock('razorpay', () =>
  jest.fn(() => ({
    orders: {
      create: async (o: any) => {
        razorpayOrders.push(o);
        return { id: `order_${razorpayOrders.length}` };
      },
    },
    payments: { fetch: async () => ({ method: 'upi' }) },
  })),
);
jest.mock('../src/middleware/rateLimiter', () => {
  const pass = (_: any, __: any, next: any) => next();
  return { otpLimiter: pass, apiLimiter: pass, loginLimiter: pass };
});

import app from '../src/app';
import { connectDatabase } from '../src/config/database';
import { env } from '../src/config/env';
import { AdminUser } from '../src/models/AdminUser.model';
import { Address } from '../src/models/Address.model';
import { Category } from '../src/models/Category.model';
import { Coupon } from '../src/models/Coupon.model';
import { Order } from '../src/models/Order.model';
import { Payment } from '../src/models/Payment.model';
import { Product } from '../src/models/Product.model';
import { User } from '../src/models/User.model';

jest.setTimeout(60000);
const token = (id: any, role = 'user') => jwt.sign({ id: String(id), role }, 'access');
const as = (t: string) => {
  const send = (m: 'get' | 'post' | 'put' | 'patch' | 'delete') => (path: string, body?: any) =>
    request(app)[m](`/api${path}`).set('Authorization', `Bearer ${t}`).send(body);
  return { get: send('get'), post: send('post'), put: send('put'), patch: send('patch') };
};
const adminId = new mongoose.Types.ObjectId();
const admin = as(token(adminId, 'admin'));

let productId: string;
const stock = async () => (await Product.findById(productId))!.variants[0].stockQty;
let phone = 9000000000;
/** A customer with an address and `quantity` packs of ₹200 mutton in the cart. */
async function shopper(quantity = 1) {
  const user = await User.create({ phone: `+91${phone++}` });
  const address = await Address.create({
    userId: user._id,
    recipientName: 'A',
    phone: '1',
    addressLine1: 'x',
    city: 'Hyderabad',
    state: 'TS',
    pincode: '500034',
  });
  const api = as(token(user._id));
  await api.post('/cart/items', { productId, sku: 'M-250', quantity }).expect(200);
  const place = (paymentMethod: string) =>
    api.post('/orders', { addressId: address.id, paymentMethod });
  return { user, api, place };
}
const sign = (orderId: string, paymentId: string) =>
  crypto.createHmac('sha256', 'unit_secret').update(`${orderId}|${paymentId}`).digest('hex');

beforeAll(async () => {
  await connectDatabase(TEST_DB);
  if (mongoose.connection.name !== TEST_DB) throw new Error('Not the test database');
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
});
afterAll(async () => {
  if (mongoose.connection.name === TEST_DB)
    await Promise.all(Object.values(mongoose.models).map((m) => m.collection.drop()));
  await mongoose.disconnect();
});
beforeEach(async () => {
  if (mongoose.connection.name !== TEST_DB) throw new Error('Not the test database');
  razorpayOrders.length = 0;
  await Promise.all(Object.values(mongoose.models).map((m) => m.deleteMany({})));
  const category = await Category.create({ name: 'Mutton', slug: 'mutton' });
  const product = await Product.create({
    categoryId: category._id,
    name: 'Liver',
    slug: 'liver',
    variants: [{ sku: 'M-250', label: '250g', weightGrams: 250, price: 20000, stockQty: 5 }],
  });
  productId = product.id;
});

test('COD: order is confirmed, stock drops, cart empties, admin delivers it as paid', async () => {
  const { api, place } = await shopper(2);
  const { body } = await place('cod').expect(200);
  const { order } = body.data;
  expect(new Date(order.deliveryDate).getUTCDay()).toBe(0);
  expect(new Date(order.deliveryDate).getTime()).toBeGreaterThan(Date.now());
  expect(order).toMatchObject({
    status: 'confirmed',
    paymentStatus: 'pending',
    subtotal: 40000,
    deliveryFee: 5000,
    total: 45000,
    address: { pincode: '500034' },
    items: [{ sku: 'M-250', name: 'Liver', unitPrice: 20000, quantity: 2, lineTotal: 40000 }],
  });
  expect(await stock()).toBe(3);
  expect((await api.get('/cart')).body.data.items).toEqual([]);

  const move = (status: string) => admin.patch(`/admin/orders/${order._id}/status`, { status });
  await move('delivered').expect(400);
  await move('packed').expect(200);
  await move('out_for_delivery').expect(200);
  const delivered = (await move('delivered').expect(200)).body.data;
  expect(delivered.paymentStatus).toBe('paid');
  expect(delivered.deliveredAt).toBeTruthy();
  expect(delivered.statusHistory.map((h: any) => h.status)).toEqual([
    'pending',
    'confirmed',
    'packed',
    'out_for_delivery',
    'delivered',
  ]);
});

test('online: nothing is reserved until the signature is verified, and verifying twice is safe', async () => {
  const { api, place } = await shopper(3);
  const { order, razorpay } = (await place('online').expect(200)).body.data;
  expect(order.status).toBe('pending');
  expect(razorpay).toEqual({
    keyId: 'rzp_test_unit',
    orderId: 'order_1',
    amount: 60000,
    currency: 'INR',
  });
  expect(razorpayOrders[0].amount).toBe(60000);
  expect(await stock()).toBe(5);

  const pay = { razorpayOrderId: 'order_1', razorpayPaymentId: 'pay_1' };
  await api.post('/payments/verify', { ...pay, razorpaySignature: 'forged' }).expect(400);
  expect((await Order.findById(order._id))!.status).toBe('pending');

  const signed = { ...pay, razorpaySignature: sign('order_1', 'pay_1') };
  for (let i = 0; i < 2; i++) {
    const { data } = (await api.post('/payments/verify', signed).expect(200)).body;
    expect(data.order).toMatchObject({ status: 'confirmed', paymentStatus: 'paid' });
    expect(data.payment).toMatchObject({ status: 'paid', method: 'upi', amount: 60000 });
  }
  expect(await stock()).toBe(2);
  expect((await api.get('/cart')).body.data.items).toEqual([]);
});

test('online: a customer cannot verify a payment that belongs to someone else', async () => {
  const { place } = await shopper();
  await place('online').expect(200);
  const other = await shopper();
  await other.api
    .post('/payments/verify', {
      razorpayOrderId: 'order_1',
      razorpayPaymentId: 'pay_1',
      razorpaySignature: sign('order_1', 'pay_1'),
    })
    .expect(404);
});

test('online: a paid order stays pending and paid when the last stock sold meanwhile', async () => {
  const { api, place } = await shopper(3);
  const { order } = (await place('online').expect(200)).body.data;
  await admin.patch(`/admin/products/${productId}/inventory`, { sku: 'M-250', stockQty: 1 });
  await api
    .post('/payments/verify', {
      razorpayOrderId: 'order_1',
      razorpayPaymentId: 'pay_1',
      razorpaySignature: sign('order_1', 'pay_1'),
    })
    .expect(409);
  expect(await Order.findById(order._id)).toMatchObject({ status: 'pending', paymentStatus: 'paid' });
  expect((await Payment.findOne())!.status).toBe('paid');
  expect(await stock()).toBe(1);
});

test('two quick COD taps place one order', async () => {
  const { place } = await shopper(1);
  const codes = (await Promise.all([place('cod'), place('cod')])).map((r: any) => r.status);
  expect(codes.filter((c: number) => c === 200)).toHaveLength(1);
  expect(await Order.countDocuments()).toBe(1);
  expect(await stock()).toBe(4);
});

test('two customers cannot both buy the last packs', async () => {
  const [a, b] = [await shopper(3), await shopper(3)];
  const codes = (await Promise.all([a.place('cod'), b.place('cod')])).map((r: any) => r.status);
  expect(codes.filter((c: number) => c === 200)).toHaveLength(1);
  expect(await stock()).toBe(2);
});

test('coupon: discount is applied, counted once, and refused on the next order', async () => {
  await Coupon.create({ code: 'FIRST50', type: 'fixed', value: 5000, minOrderValue: 30000 });
  const { api, place } = await shopper(1);
  await api.post('/cart/apply-coupon', { code: 'first50' }).expect(400);
  await api.patch('/cart/items/M-250', { quantity: 2 }).expect(200);
  const cart = (await api.post('/cart/apply-coupon', { code: 'first50' }).expect(200)).body.data;
  expect(cart).toMatchObject({ subtotal: 40000, discount: 5000, total: 40000 });
  const { order } = (await place('cod').expect(200)).body.data;
  expect(order).toMatchObject({ couponCode: 'FIRST50', discount: 5000, total: 40000 });
  expect((await Coupon.findOne())!.usedCount).toBe(1);

  await api.post('/cart/items', { productId, sku: 'M-250', quantity: 2 }).expect(200);
  await api.post('/cart/apply-coupon', { code: 'FIRST50' }).expect(400);
});

test('settings: closed shop, pincode, minimum and COD limits refuse an order', async () => {
  const { place } = await shopper(1);
  const open = {
    isAcceptingOrders: true,
    serviceablePincodes: [],
    minOrderValue: 0,
    codEnabled: true,
  };
  for (const rule of [
    { isAcceptingOrders: false },
    { serviceablePincodes: ['110001'] },
    { minOrderValue: 20001 },
    { codEnabled: false },
    { codMaxOrderValue: 24999 },
  ]) {
    await admin.put('/admin/settings', { ...open, ...rule }).expect(200);
    await place('cod').expect(400);
  }
  await admin.put('/admin/settings', { ...open, codMaxOrderValue: 25000 }).expect(200);
  await place('cod').expect(200);
});

test('cart: a sold-out pack is listed apart with its size, and is not charged', async () => {
  const { api } = await shopper(2);
  await admin.patch(`/admin/products/${productId}/inventory`, { sku: 'M-250', stockQty: 1 }).expect(200);
  expect((await api.get('/cart').expect(200)).body.data).toMatchObject({
    items: [],
    unavailable: [{ sku: 'M-250', label: '250g', stockQty: 1 }],
    total: 0,
  });
});

test('editing a product keeps the current stock', async () => {
  const variants = [{ sku: 'M-250', label: '250g', weightGrams: 250, price: 25000, stockQty: 99 }];
  await admin.put(`/admin/products/${productId}`, { variants }).expect(200);
  const [variant] = (await Product.findById(productId))!.variants;
  expect(variant).toMatchObject({ price: 25000, stockQty: 5 });
});

test('auth: OTP signs in, the refresh token rotates, a blocked user is refused', async () => {
  const user = { phone: '+919876543210' };
  await request(app).post('/api/auth/send-otp').send({ phone: '98765' }).expect(400);
  await request(app).post('/api/auth/send-otp').send(user).expect(200);
  const verify = () => request(app).post('/api/auth/verify-otp').send({ ...user, otp: '123456' });
  const { refreshToken } = (await verify().expect(200)).body.data;
  const refresh = (t: string) => request(app).post('/api/auth/refresh').send({ refreshToken: t });
  const next = (await refresh(refreshToken).expect(200)).body.data.refreshToken;
  await refresh(refreshToken).expect(401);

  await User.updateOne(user, { isActive: false });
  await refresh(next).expect(401);
  await request(app).post('/api/auth/send-otp').send(user).expect(200);
  await verify().expect(403);
});

test('auth: in production without SMS, only a tester signs in, and only with the private code', async () => {
  const send = (phone: string) => request(app).post('/api/auth/send-otp').send({ phone });
  const verify = (phone: string, otp: string) =>
    request(app).post('/api/auth/verify-otp').send({ phone, otp });
  const [tester, stranger] = ['+919000000001', '+919000000002'];
  await send(stranger).expect(200); // a code requested in development must not work in production

  env.NODE_ENV = 'production';
  try {
    await send(stranger).expect(503);
    await verify(stranger, '123456').expect(400);
    const { body } = await send(tester).expect(200);
    expect(JSON.stringify(body)).not.toContain('482913');
    await verify(tester, '123456').expect(400);
    await verify(tester, '482913').expect(200);
  } finally {
    env.NODE_ENV = 'test';
  }
});

test('a customer cannot unblock themselves or change phone through the profile', async () => {
  const { user, api } = await shopper();
  await api.patch('/users/me', { name: 'New', phone: '+911111111111', isActive: false }).expect(200);
  expect(await User.findById(user._id)).toMatchObject({
    name: 'New',
    phone: user.phone,
    isActive: true,
  });
});

test('addresses: only one default, and an unserved pincode is refused', async () => {
  const { api } = await shopper();
  const base = {
    recipientName: 'A',
    phone: '1',
    addressLine1: 'y',
    city: 'c',
    state: 's',
    pincode: '500001',
    isDefault: true,
  };
  const first = (await api.post('/addresses', base).expect(200)).body.data;
  await api.post('/addresses', base).expect(200);
  await api.put(`/addresses/${first._id}`, { isDefault: true }).expect(200);
  const defaults = (await api.get('/addresses')).body.data.filter((a: any) => a.isDefault);
  expect(defaults.map((a: any) => a._id)).toEqual([first._id]);

  await admin.put('/admin/settings', { serviceablePincodes: ['500034'] }).expect(200);
  await api.post('/addresses', base).expect(400);
});

test('admin: signing in returns a working token and never the password hash', async () => {
  await AdminUser.create({ email: 'a@b.in', passwordHash: await bcrypt.hash('right', 4) });
  const login = (password: string) =>
    request(app).post('/api/admin/auth/login').send({ email: 'a@b.in', password });
  await login('wrong').expect(401);
  const { body } = await login('right').expect(200);
  expect(JSON.stringify(body)).not.toContain('passwordHash');
  await as(body.data.token).get('/admin/orders').expect(200);
});

test('admin: open orders come with their next step, and customers are refused', async () => {
  const { api, place } = await shopper();
  const { order } = (await place('cod').expect(200)).body.data;
  const open = '/admin/orders?status=confirmed,packed,out_for_delivery';
  await api.get(open).expect(403);

  expect((await admin.get(open)).body.data).toMatchObject([{ status: 'confirmed', nextStatus: 'packed' }]);
  const move = async (status: string) =>
    (await admin.patch(`/admin/orders/${order._id}/status`, { status }).expect(200)).body.data;
  expect((await move('packed')).nextStatus).toBe('out_for_delivery');
  await move('out_for_delivery');
  expect((await move('delivered')).nextStatus).toBeUndefined();
  expect((await admin.get(open)).body.data).toEqual([]);
  expect((await admin.get('/admin/orders?status=delivered&limit=50')).body.data).toHaveLength(1);
});

test('admin: settings refuse a negative or fractional amount', async () => {
  await admin.put('/admin/settings', { deliveryFee: -100 }).expect(400);
  await admin.put('/admin/settings', { deliveryFee: 10.5 }).expect(400);
  const { body } = await admin.put('/admin/settings', { deliveryFee: 3000 }).expect(200);
  expect(body.data.deliveryFee).toBe(3000);
});

test('admin: adds an item with a photo that customers can see and buy', async () => {
  const jpeg = Buffer.concat([Buffer.from('ffd8ffe0', 'hex'), Buffer.alloc(200_000)]);
  const upload = (who: string, body: string) =>
    request(app)
      .post('/api/admin/photos')
      .set('Authorization', `Bearer ${who}`)
      .set('Content-Type', 'text/plain')
      .send(body);
  const adminToken = token(adminId, 'admin');
  await upload(token(adminId), jpeg.toString('base64')).expect(403);
  await upload(adminToken, 'not a photo').expect(400);
  const { path } = (await upload(adminToken, jpeg.toString('base64')).expect(200)).body.data;
  const photo = await request(app).get(path).expect(200).expect('Content-Type', 'image/jpeg');
  expect(photo.body.equals(jpeg)).toBe(true);

  const item = {
    name: 'Mutton Keema',
    images: [path],
    variants: [{ weightGrams: 500, label: '500g', price: 65000, stockQty: 3 }],
  };
  const { body } = await admin.post('/admin/products', item).expect(200);
  await admin.post('/admin/products', item).expect(409);
  const { api } = await shopper();
  const list = (await api.get('/products').expect(200)).body.data;
  expect(JSON.stringify(list)).toContain('Mutton Keema');
  const { sku } = body.data.variants[0];
  await api.post('/cart/items', { productId: body.data._id, sku, quantity: 1 }).expect(200);
});

test('admin: a new coupon works, and stops when switched off', async () => {
  const { body } = await admin
    .post('/admin/coupons', { code: 'sunday10', type: 'percentage', value: 10 })
    .expect(200);
  const { api } = await shopper();
  const apply = () => api.post('/cart/apply-coupon', { code: 'SUNDAY10' });
  expect((await apply().expect(200)).body.data.discount).toBe(2000);
  await admin.put(`/admin/coupons/${body.data._id}`, { isActive: false }).expect(200);
  await apply().expect(400);
});
