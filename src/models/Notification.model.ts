import { Schema, model } from 'mongoose';

const NotificationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: ['order_update', 'promo', 'system'], default: 'system' },
    title: { type: String, required: true },
    message: { type: String, required: true },
    imageUrl: String,
    orderId: { type: Schema.Types.ObjectId, ref: 'Order' },
    readAt: Date,
  },
  { timestamps: true },
);
NotificationSchema.index({ userId: 1, createdAt: -1 });
NotificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });
export const Notification = model('Notification', NotificationSchema);
