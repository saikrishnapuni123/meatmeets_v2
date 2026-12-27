import { Coupon } from '../../models/Coupon.model';
import { Order } from '../../models/Order.model';
import { ValidationError } from '../../shared/errors/ValidationError';

export const couponService = {
  /** Checks every coupon rule and returns the discount in paise. */
  async validate(userId: string, code: string, subtotal: number) {
    const coupon = await Coupon.findOne({ code: String(code).toUpperCase(), isActive: true });
    const now = new Date();
    if (!coupon || (coupon.startsAt && coupon.startsAt > now))
      throw new ValidationError('Invalid coupon');
    if (coupon.expiresAt && coupon.expiresAt <= now)
      throw new ValidationError('This coupon has expired');
    if (subtotal < coupon.minOrderValue)
      throw new ValidationError(`Add items worth ₹${coupon.minOrderValue / 100} to use this coupon`);
    if (coupon.usageLimit != null && coupon.usedCount >= coupon.usageLimit)
      throw new ValidationError('This coupon has been fully used');

    const placed = { userId, status: { $ne: 'pending' as const } };
    if (coupon.firstOrderOnly && (await Order.exists(placed)))
      throw new ValidationError('This coupon is only for your first order');
    if ((await Order.countDocuments({ ...placed, couponCode: coupon.code })) >= coupon.perUserLimit)
      throw new ValidationError('You have already used this coupon');

    const raw =
      coupon.type === 'percentage' ? Math.floor((subtotal * coupon.value) / 100) : coupon.value;
    return { code: coupon.code, discount: Math.min(raw, coupon.maxDiscount ?? raw, subtotal) };
  },
};
