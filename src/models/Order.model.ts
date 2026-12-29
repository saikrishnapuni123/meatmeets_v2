import { Schema, model } from 'mongoose';
import { ORDER_STATUSES } from '../shared/constants/orderStatuses';
import { PAYMENT_METHODS } from '../shared/constants/paymentMethods';
import { paise } from './fields';

const OrderItemSchema = new Schema(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    sku: { type: String, required: true },
    name: { type: String, required: true },
    image: String,
    label: String,
    weightGrams: Number,
    unitPrice: { ...paise, required: true },
    quantity: { type: Number, required: true },
    lineTotal: { ...paise, required: true },
  },
  { _id: false },
);
const AddressSnapshotSchema = new Schema(
  {
    recipientName: String,
    phone: String,
    addressLine1: String,
    addressLine2: String,
    landmark: String,
    city: String,
    state: String,
    pincode: String,
    latitude: Number,
    longitude: Number,
  },
  { _id: false },
);
const StatusSchema = new Schema(
  {
    status: { type: String, enum: ORDER_STATUSES },
    note: String,
    at: { type: Date, default: Date.now },
    by: { type: Schema.Types.ObjectId, ref: 'AdminUser' },
  },
  { _id: false },
);
const OrderSchema = new Schema(
  {
    orderNumber: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    items: [OrderItemSchema],
    address: { type: AddressSnapshotSchema, required: true },
    subtotal: { ...paise, required: true },
    deliveryFee: { ...paise, required: true },
    couponCode: String,
    discount: { ...paise, default: 0 },
    total: { ...paise, required: true },
    paymentMethod: { type: String, enum: PAYMENT_METHODS, required: true },
    paymentStatus: { type: String, enum: ['pending', 'paid'], default: 'pending' },
    status: { type: String, enum: ORDER_STATUSES, default: 'pending' },
    statusHistory: [StatusSchema],
    notes: String,
    deliveryDate: Date,
    deliveredAt: Date,
  },
  { timestamps: true },
);
OrderSchema.index({ userId: 1, createdAt: -1 });
OrderSchema.index({ status: 1, createdAt: -1 });
export const Order = model('Order', OrderSchema);
