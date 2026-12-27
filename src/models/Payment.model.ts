import { Schema, model } from 'mongoose';
import { paise } from './fields';

const PaymentSchema = new Schema(
  {
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    razorpayOrderId: { type: String, required: true, unique: true },
    razorpayPaymentId: { type: String, unique: true, sparse: true },
    amount: { ...paise, required: true },
    currency: { type: String, default: 'INR' },
    method: String,
    status: { type: String, enum: ['created', 'paid'], default: 'created' },
  },
  { timestamps: true },
);
export const Payment = model('Payment', PaymentSchema);
