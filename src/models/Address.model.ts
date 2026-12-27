import { Schema, model } from 'mongoose';

const AddressSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    label: { type: String, enum: ['Home', 'Work', 'Other'], default: 'Home' },
    recipientName: { type: String, required: true },
    phone: { type: String, required: true },
    addressLine1: { type: String, required: true },
    addressLine2: String,
    landmark: String,
    city: { type: String, required: true },
    state: { type: String, required: true },
    pincode: { type: String, required: true, match: /^\d{6}$/ },
    latitude: Number,
    longitude: Number,
    isDefault: { type: Boolean, default: false },
  },
  { timestamps: true },
);
export const Address = model('Address', AddressSchema);
