import { Schema, model } from 'mongoose';

const UserSchema = new Schema(
  {
    phone: { type: String, required: true, unique: true },
    name: { type: String, maxlength: 100 },
    email: String,
    avatar: String,
    isActive: { type: Boolean, default: true },
    fcmTokens: [String],
  },
  { timestamps: true },
);
export const User = model('User', UserSchema);
