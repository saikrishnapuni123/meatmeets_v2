import { Router } from 'express';
import authRoutes from '../modules/auth/auth.routes';
import userRoutes from '../modules/users/user.routes';
import addressRoutes from '../modules/addresses/address.routes';
import categoryRoutes from '../modules/categories/category.routes';
import productRoutes from '../modules/products/product.routes';
import cartRoutes from '../modules/cart/cart.routes';
import orderRoutes from '../modules/orders/order.routes';
import paymentRoutes from '../modules/payments/payment.routes';
import couponRoutes from '../modules/coupons/coupon.routes';
import notificationRoutes from '../modules/notifications/notification.routes';
import adminRoutes from '../modules/admin/admin.routes';
import { getSettings, isServiceable } from '../models/Settings.model';
import { AREA_NAMES } from '../shared/constants/deliveryAreas';
const router = Router();
const areaName = (pincode: string) => AREA_NAMES[pincode] ?? pincode;
router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/addresses', addressRoutes);
router.use('/categories', categoryRoutes);
router.use('/products', productRoutes);
router.use('/cart', cartRoutes);
router.use('/orders', orderRoutes);
router.use('/payments', paymentRoutes);
router.use('/coupons', couponRoutes);
router.use('/notifications', notificationRoutes);
router.use('/admin', adminRoutes);
/** The areas we deliver to. */
router.get('/delivery', async (_req, res, next) => {
  try {
    const { serviceablePincodes } = await getSettings();
    const data = serviceablePincodes.map((pincode) => ({ pincode, name: areaName(pincode) }));
    res.json({ success: true, data });
  } catch (e) {
    next(e);
  }
});
/** Whether we deliver to a pincode. Open to everyone, so the app can ask before sign-in. */
router.get('/delivery/:pincode', async (req, res, next) => {
  try {
    const serviceable = isServiceable(await getSettings(), req.params.pincode);
    res.json({ success: true, data: { serviceable, area: areaName(req.params.pincode) } });
  } catch (e) {
    next(e);
  }
});
export default router;
