import { Schema, model } from 'mongoose';

const RefreshTokenSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    tokenHash: { type: String, required: true, unique: true },
    deviceInfo: String,
    revokedAt: Date,
    expiresAt: { type: Date, required: true, expires: 0 },
  },
  { timestamps: true },
);
export const RefreshToken = model('RefreshToken', RefreshTokenSchema);
