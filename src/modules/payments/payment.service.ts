import { razorpayConfig } from '../../config/razorpay';
import { Order } from '../../models/Order.model';
import { Payment } from '../../models/Payment.model';
import { AppError } from '../../shared/errors/AppError';
import { NotFoundError } from '../../shared/errors/NotFoundError';
import { ValidationError } from '../../shared/errors/ValidationError';
import { verifyRazorpaySignature } from '../../shared/utils/razorpaySignature';
import { confirmOrder } from '../orders/order.service';

export const paymentService = {
  /** Safe to call again with the same payment. */
  async verify(userId: string, body: any) {
    const { client, keySecret } = razorpayConfig();
    const razorpayOrderId = String(body.razorpayOrderId);
    const razorpayPaymentId = String(body.razorpayPaymentId);
    if (
      !verifyRazorpaySignature(razorpayOrderId, razorpayPaymentId, body.razorpaySignature, keySecret)
    )
      throw new ValidationError('Invalid payment signature');

    // The method is only for display, so a failed lookup must not block a paid order.
    const method = await client.payments.fetch(razorpayPaymentId).then(
      (p) => p.method,
      () => undefined,
    );
    const payment = await Payment.findOneAndUpdate(
      { razorpayOrderId, userId },
      { status: 'paid', razorpayPaymentId, method },
      { new: true },
    );
    if (!payment) throw new NotFoundError('Payment not found');
    // Saved before confirming, so the store can see the money arrived even if confirming fails.
    await Order.updateOne({ _id: payment.orderId }, { paymentStatus: 'paid' });
    try {
      return { order: await confirmOrder(payment.orderId), payment };
    } catch (e) {
      if (e instanceof AppError)
        throw new AppError(
          409,
          `We received your payment, but ${e.message}. The store will contact you.`,
          e.code,
        );
      throw e;
    }
  },
  get: (userId: string, orderId: string) =>
    Payment.findOne({ userId, orderId }).sort({ createdAt: -1 }),
};
