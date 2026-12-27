import { Cart } from '../../models/Cart.model';
import { Product } from '../../models/Product.model';
import { NotFoundError } from '../../shared/errors/NotFoundError';
import { couponService } from '../coupons/coupon.service';
import { priceCart } from './cart.pricing';

const loadCart = (userId: string) =>
  Cart.findOneAndUpdate({ userId }, {}, { new: true, upsert: true });

type CartDoc = Awaited<ReturnType<typeof loadCart>>;
async function saveAndPrice(userId: string, cart: CartDoc) {
  await cart.save();
  return priceCart(userId, cart);
}

export const cartService = {
  get: async (userId: string) => priceCart(userId, await loadCart(userId)),
  async add(userId: string, { productId, sku, quantity }: any) {
    const product = await Product.findOne({ _id: productId, isActive: true });
    if (!product?.variants.some((v) => v.sku === sku)) throw new NotFoundError('Product not found');
    const cart = await loadCart(userId);
    const item = cart.items.find((i) => i.sku === sku);
    if (item) item.quantity += quantity;
    else cart.items.push({ productId, sku, quantity });
    return saveAndPrice(userId, cart);
  },
  async update(userId: string, sku: string, quantity: number) {
    if (quantity <= 0) return cartService.remove(userId, sku);
    const cart = await loadCart(userId);
    const item = cart.items.find((i) => i.sku === sku);
    if (!item) throw new NotFoundError('Item not found');
    item.quantity = quantity;
    return saveAndPrice(userId, cart);
  },
  async remove(userId: string, sku: string): Promise<Awaited<ReturnType<typeof priceCart>>> {
    const cart = await loadCart(userId);
    cart.set(
      'items',
      cart.items.filter((i) => i.sku !== sku),
    );
    return saveAndPrice(userId, cart);
  },
  async clear(userId: string) {
    await Cart.updateOne({ userId }, { items: [], $unset: { couponCode: 1 } });
    return cartService.get(userId);
  },
  async applyCoupon(userId: string, code: string) {
    const cart = await loadCart(userId);
    const { subtotal } = await priceCart(userId, { items: cart.items });
    cart.couponCode = (await couponService.validate(userId, code, subtotal)).code;
    return saveAndPrice(userId, cart);
  },
  async removeCoupon(userId: string) {
    await Cart.updateOne({ userId }, { $unset: { couponCode: 1 } });
    return cartService.get(userId);
  },
};
