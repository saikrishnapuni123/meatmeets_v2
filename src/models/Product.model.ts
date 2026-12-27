import { Schema, model } from 'mongoose';
import { paise } from './fields';

const VariantSchema = new Schema(
  {
    sku: { type: String, required: true },
    label: String,
    weightGrams: { type: Number, required: true },
    price: { ...paise, required: true },
    compareAtPrice: paise,
    stockQty: { type: Number, default: 0, min: 0 },
    isAvailable: { type: Boolean, default: true },
  },
  { _id: false },
);
const ProductSchema = new Schema(
  {
    categoryId: { type: Schema.Types.ObjectId, ref: 'Category', required: true },
    name: { type: String, required: true },
    slug: { type: String, required: true, unique: true },
    description: String,
    images: [String],
    badge: String,
    variants: {
      type: [VariantSchema],
      validate: {
        // The unique index only compares different products, not sizes within one.
        validator: (v: { sku: string }[]) =>
          v.length > 0 && new Set(v.map((x) => x.sku)).size === v.length,
        message: 'A product needs at least one variant, each with a different sku',
      },
    },
    nutritionalInfo: {
      calories: Number,
      protein: Number,
      fat: Number,
      carbohydrates: Number,
    },
    tags: [String],
    isFeatured: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);
ProductSchema.index({ 'variants.sku': 1 }, { unique: true });
ProductSchema.index({ categoryId: 1, isActive: 1 });
ProductSchema.index({ name: 'text', description: 'text', tags: 'text' });
export const Product = model('Product', ProductSchema);
