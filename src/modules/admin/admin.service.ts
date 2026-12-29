import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { env } from '../../config/env';
import { AdminUser } from '../../models/AdminUser.model';
import { User } from '../../models/User.model';
import { Photo } from '../../models/Photo.model';
import { Product } from '../../models/Product.model';
import { Category } from '../../models/Category.model';
import { Order } from '../../models/Order.model';
import { Coupon } from '../../models/Coupon.model';
import { Notification } from '../../models/Notification.model';
import { Banner } from '../../models/Banner.model';
import { getSettings, updateSettings } from '../../models/Settings.model';
import { ADMIN_NEXT_STATUS, OrderStatus } from '../../shared/constants/orderStatuses';
import { NotFoundError } from '../../shared/errors/NotFoundError';
import { UnauthorizedError } from '../../shared/errors/UnauthorizedError';
import { ValidationError } from '../../shared/errors/ValidationError';
import { slugify } from '../../shared/utils/slug';
/** An order as the admin app needs it. `nextStatus` is empty when there is no next step. */
const withNextStatus = (order: any) => ({
  ...order.toObject(),
  nextStatus: ADMIN_NEXT_STATUS[order.status as OrderStatus],
});

export const adminService = {
  async login(email: string, password: string) {
    const admin: any = await AdminUser.findOne({ email: String(email), isActive: true });
    const ok = admin && (await bcrypt.compare(String(password), admin.passwordHash));
    if (!ok) throw new UnauthorizedError('Wrong email or password');
    admin.lastLoginAt = new Date();
    await admin.save();
    const token = jwt.sign({ id: admin._id.toString(), role: admin.role }, env.JWT_ACCESS_SECRET, {
      expiresIn: '7d',
    });
    return { token };
  },
  async stats() {
    const orders = await Order.countDocuments();
    const users = await User.countDocuments();
    const products = await Product.countDocuments();
    const revenue = await Order.aggregate([
      { $match: { status: { $ne: 'pending' } } },
      { $group: { _id: null, revenue: { $sum: '$total' } } },
    ]);
    return { orders, users, products, revenue: revenue[0]?.revenue || 0 };
  },
  /** `status` can list several, separated by commas. Without `limit`, returns every match. */
  async listOrders(q: any) {
    const filter: any = {};
    if (q.status) filter.status = { $in: String(q.status).split(',') };
    if (q.search) filter.orderNumber = { $regex: q.search, $options: 'i' };
    const orders = await Order.find(filter)
      .sort({ createdAt: -1 })
      .limit(Number(q.limit) || 0);
    return orders.map(withNextStatus);
  },
  async updateOrderStatus(id: string, body: any, adminId?: string) {
    const order = await Order.findById(id);
    if (!order) throw new NotFoundError('Order not found');
    const next = ADMIN_NEXT_STATUS[order.status];
    if (!next || body.status !== next)
      throw new ValidationError(`An order can't move from ${order.status} to ${body.status}`);
    order.status = next;
    order.statusHistory.push({ status: next, note: body.note, by: adminId });
    if (next === 'delivered') {
      order.deliveredAt = new Date();
      order.paymentStatus = 'paid';
    }
    return withNextStatus(await order.save());
  },
  products: () => Product.find().sort({ createdAt: -1 }),
  /** Saves a base64 JPEG or PNG and returns the address to put in a product's `images`. */
  async addPhoto(base64: unknown) {
    const data = Buffer.from(typeof base64 === 'string' ? base64 : '', 'base64');
    const start = data.toString('hex', 0, 4);
    const type = start.startsWith('ffd8ff') ? 'image/jpeg' : start === '89504e47' ? 'image/png' : '';
    if (!type) throw new ValidationError('The photo must be a JPEG or PNG');
    const photo = await Photo.create({ data, type });
    return { path: `/public/photos/${photo.id}` };
  },
  /** Fills in the slug, the skus and the category when they are left out. */
  async createProduct({ variants = [], ...b }: any) {
    const slug = slugify(String(b.name ?? ''));
    const category = b.categoryId ?? (await Category.findOne().sort({ sortOrder: 1 }));
    return Product.create({
      slug,
      ...b,
      categoryId: category,
      variants: variants.map((v: any) => ({
        sku: `${slug}-${v.weightGrams}`.toUpperCase(),
        ...v,
      })),
    });
  },
  /** Keeps the current stock of existing sizes. Use `setStock` to change it. */
  updateProduct: (id: string, { variants, ...b }: any) =>
    mongoose.connection.transaction(async (session) => {
      const product = await Product.findById(id).session(session);
      if (!product) throw new NotFoundError('Product not found');
      product.set(b);
      if (variants) {
        const stock = new Map(product.variants.map((v) => [v.sku, v.stockQty]));
        product.set(
          'variants',
          variants.map((v: any) => ({ ...v, stockQty: stock.get(v.sku) ?? v.stockQty })),
        );
      }
      return product.save({ session });
    }),
  deleteProduct: (id: string) => Product.findByIdAndUpdate(id, { isActive: false }, { new: true }),
  async setStock(id: string, { sku, stockQty }: any) {
    if (!Number.isInteger(stockQty) || stockQty < 0)
      throw new ValidationError('stockQty must be a whole number, 0 or more');
    const product = await Product.findOneAndUpdate(
      { _id: id, 'variants.sku': String(sku) },
      { 'variants.$.stockQty': stockQty },
      { new: true },
    );
    if (!product) throw new NotFoundError('Product or sku not found');
    return product;
  },
  users: () => User.find().sort({ createdAt: -1 }),
  userStatus: (id: string, b: any) =>
    User.findByIdAndUpdate(id, { isActive: b.isActive }, { new: true }),
  async sendNotification(b: any) {
    let ids = b.userIds;
    if (!ids?.length) {
      const users = await User.find({}, '_id');
      ids = users.map((u: any) => u._id);
    }
    await Notification.insertMany(
      ids.map((userId: any) => ({
        userId,
        title: b.title,
        message: b.message,
        orderId: b.orderId,
        type: b.type || 'promo',
        imageUrl: b.imageUrl,
      })),
    );
    return true;
  },
  coupons: () => Coupon.find().sort({ createdAt: -1 }),
  createCoupon: (b: any) => Coupon.create(b),
  updateCoupon: (id: string, b: any) => Coupon.findByIdAndUpdate(id, b, { new: true }),
  banners: () => Banner.find().sort({ sortOrder: 1 }),
  createBanner: (b: any) => Banner.create(b),
  updateBanner: (id: string, b: any) => Banner.findByIdAndUpdate(id, b, { new: true }),
  deleteBanner: (id: string) => Banner.findByIdAndDelete(id),
  settings: getSettings,
  updateSettings,
  categories: () => Category.find().sort({ sortOrder: 1 }),
  createCategory: (b: any) => Category.create(b),
  updateCategory: (id: string, b: any) => Category.findByIdAndUpdate(id, b, { new: true }),
};
