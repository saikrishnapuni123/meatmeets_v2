import mongoose from 'mongoose';
import { razorpayConfig } from '../../config/razorpay';
import { Address } from '../../models/Address.model';
import { Cart } from '../../models/Cart.model';
import { Coupon } from '../../models/Coupon.model';
import { Order } from '../../models/Order.model';
import { Payment } from '../../models/Payment.model';
import { Product } from '../../models/Product.model';
import { getSettings, isServiceable } from '../../models/Settings.model';
import { AppError } from '../../shared/errors/AppError';
import { NotFoundError } from '../../shared/errors/NotFoundError';
import { ValidationError } from '../../shared/errors/ValidationError';
import { generateOrderNumber } from '../../shared/utils/generateOrderNumber';
import { pagination } from '../../shared/utils/pagination';
import { priceCart } from '../cart/cart.pricing';
import { CreateOrderDto } from './order.dto';

/** Checks every rule in "Placing an order" (docs/DATABASE.md) and returns the order's contents. */
async function checkout(userId: string, { addressId, paymentMethod, notes }: CreateOrderDto) {
  const [settings, cart, address] = await Promise.all([
    getSettings(),
    Cart.findOne({ userId }),
    Address.findOne({ _id: addressId, userId }).lean(),
  ]);
  if (!settings.isAcceptingOrders) throw new ValidationError('The shop is closed right now');
  if (!cart?.items.length) throw new ValidationError('Cart is empty');
  if (!address) throw new NotFoundError('Address not found');
  if (!isServiceable(settings, address.pincode))
    throw new ValidationError(`We don't deliver to ${address.pincode} yet`);

  const { unavailable, couponError, ...priced } = await priceCart(userId, cart);
  if (unavailable.length)
    throw new ValidationError(
      `Not available: ${unavailable.map((i) => i.name ?? i.sku).join(', ')}`,
    );
  if (couponError) throw new ValidationError(couponError);
  if (priced.subtotal < settings.minOrderValue)
    throw new ValidationError(`The minimum order is ₹${settings.minOrderValue / 100}`);
  if (paymentMethod === 'cod') {
    if (!settings.codEnabled) throw new ValidationError('Cash on delivery is not available');
    if (settings.codMaxOrderValue != null && priced.total > settings.codMaxOrderValue)
      throw new ValidationError(
        `Cash on delivery is only for orders up to ₹${settings.codMaxOrderValue / 100}`,
      );
  }
  return { ...priced, userId, address, paymentMethod, notes };
}

/** Moves a `pending` order to `confirmed`. Running it again on a confirmed order changes nothing. */
export const confirmOrder = (orderId: mongoose.Types.ObjectId) =>
  mongoose.connection.transaction(async (session) => {
    const order = await Order.findOneAndUpdate(
      { _id: orderId, status: 'pending' },
      { status: 'confirmed', $push: { statusHistory: { status: 'confirmed' } } },
      { new: true, session },
    );
    if (!order) return Order.findById(orderId).session(session).orFail();

    for (const { productId, sku, name, quantity } of order.items) {
      const { modifiedCount } = await Product.updateOne(
        { _id: productId, variants: { $elemMatch: { sku, stockQty: { $gte: quantity } } } },
        { $inc: { 'variants.$.stockQty': -quantity } },
        { session },
      );
      if (!modifiedCount) throw new AppError(409, `${name} is out of stock`, 'OUT_OF_STOCK');
    }
    if (order.couponCode)
      await Coupon.updateOne({ code: order.couponCode }, { $inc: { usedCount: 1 } }, { session });

    const emptied = await Cart.updateOne(
      { userId: order.userId, 'items.0': { $exists: true } },
      { items: [], $unset: { couponCode: 1 } },
      { session },
    );
    // Two quick taps create two COD orders from one cart. Only the first finds the cart full.
    if (order.paymentMethod === 'cod' && !emptied.modifiedCount)
      throw new AppError(409, 'This order was already placed', 'ALREADY_PLACED');
    return order;
  });

async function startPayment(order: { _id: any; userId: any; total: number }) {
  const { client, keyId } = razorpayConfig();
  const { id: razorpayOrderId } = await client.orders.create({
    amount: order.total,
    currency: 'INR',
    receipt: String(order._id),
  });
  await Payment.create({
    orderId: order._id,
    userId: order.userId,
    razorpayOrderId,
    amount: order.total,
  });
  return { keyId, orderId: razorpayOrderId, amount: order.total, currency: 'INR' };
}

export const orderService = {
  /** COD orders come back `confirmed`. Online orders come back `pending`, with what the app needs to open Razorpay. */
  async create(userId: string, body: CreateOrderDto) {
    const order = await Order.create({
      ...(await checkout(userId, body)),
      orderNumber: generateOrderNumber(),
      statusHistory: [{ status: 'pending' }],
    });
    try {
      if (body.paymentMethod === 'cod') return { order: await confirmOrder(order._id) };
      return { order, razorpay: await startPayment(order) };
    } catch (e) {
      // The customer has not paid, so an order that could not start is removed.
      await Order.deleteOne({ _id: order._id, status: 'pending' });
      throw e;
    }
  },
  async list(userId: string, q: any) {
    const { page, limit, skip } = pagination(q.page, q.limit);
    const filter: any = { userId };
    if (q.status) filter.status = q.status;
    const orders = await Order.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit);
    const total = await Order.countDocuments(filter);
    return { orders, meta: { page, limit, total } };
  },
  async get(userId: string, id: string) {
    const order = await Order.findOne({ _id: id, userId });
    if (!order) throw new NotFoundError('Order not found');
    return order;
  },
  /** Replaces the cart with the items of an earlier order, at today's prices. */
  async reorder(userId: string, id: string) {
    const order = await orderService.get(userId, id);
    const items = order.items.map(({ productId, sku, quantity }) => ({ productId, sku, quantity }));
    const cart = await Cart.findOneAndUpdate({ userId }, { items }, { upsert: true, new: true });
    return priceCart(userId, cart);
  },
};
