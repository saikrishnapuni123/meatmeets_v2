import { Schema, model } from 'mongoose';

const BannerSchema = new Schema(
  {
    title: String,
    image: String,
    actionType: { type: String, enum: ['product', 'category', 'none'], default: 'none' },
    actionValue: String,
    sortOrder: Number,
    isActive: { type: Boolean, default: true },
    startsAt: Date,
    endsAt: Date,
  },
  { timestamps: true },
);
export const Banner = model('Banner', BannerSchema);
