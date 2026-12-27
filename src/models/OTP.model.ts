import { Schema, model } from 'mongoose';

const OTPSchema = new Schema(
  {
    phone: { type: String, required: true },
    sessionId: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    isUsed: { type: Boolean, default: false },
    expiresAt: { type: Date, required: true, expires: 0 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
OTPSchema.index({ phone: 1, createdAt: -1 });
export const OTP = model('OTP', OTPSchema);
