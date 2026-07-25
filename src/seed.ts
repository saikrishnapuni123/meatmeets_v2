import bcrypt from 'bcryptjs';
import { connectDatabase } from './config/database';
import { Category } from './models/Category.model';
import { Product } from './models/Product.model';
import { Inventory } from './models/Inventory.model';
import { Coupon } from './models/Coupon.model';
import { AdminUser } from './models/AdminUser.model';
async function seed() {
  await connectDatabase();
  const cat = await Category.findOneAndUpdate(
    { slug: 'mutton' },
    {
      name: 'Mutton',
      slug: 'mutton',
      description: 'Fresh mutton products',
      sortOrder: 1,
      isActive: true,
    },
    { upsert: true, new: true },
  );
  const products = [
    {
      name: 'Mutton Curry Cut With Bone',
      slug: 'mutton-curry-cut-with-bone',
      categoryId: cat._id,
      description: 'Premium bone-in mutton cuts, carefully sourced and curry-cut. The bone marrow imparts a deep, gelatinous richness and robust flavour to slow-cooked gravies, shorbas, and traditional biryanis.',
      images: ['/public/products/mutton_with_bone.png'],
      weightVariants: [
        { weight: 500, label: '500g', price: 60000, sku: 'MCCB-500' },
        { weight: 1000, label: '1kg', price: 120000, sku: 'MCCB-1000' },
      ],
      nutritionalInfo: { calories: 206, protein: 19, fat: 14, carbohydrates: 0, per100g: true },
      freshnessTags: ['Farm Fresh', 'No Preservatives'],
      isFeatured: true,
      isActive: true,
      tags: ['mutton', 'curry cut'],
    },
    {
      name: 'Boneless Mutton',
      slug: 'boneless-mutton',
      categoryId: cat._id,
      description: 'Fresh, pasture-raised boneless mutton, hand-cut into tender, bite-sized cubes. Perfectly lean and rich in flavour, making it ideal for classic mutton curries, stews, and succulent mutton tikka.',
      images: ['/public/products/boneless_mutton.png'],
      weightVariants: [
        { weight: 500, label: '500g', price: 70000, sku: 'BM-500' },
        { weight: 1000, label: '1kg', price: 140000, sku: 'BM-1000' },
      ],
      nutritionalInfo: { calories: 143, protein: 20, fat: 7, carbohydrates: 0, per100g: true },
      freshnessTags: ['Fresh Cut'],
      isFeatured: true,
      isActive: true,
      tags: ['mutton', 'boneless'],
    },
    {
      name: 'Fresh Mutton Liver (Kaleji)',
      slug: 'fresh-mutton-liver-kaleji',
      categoryId: cat._id,
      description: 'Premium fresh mutton liver (kaleji), exceptionally rich in iron, Vitamin A, and Vitamin B12. Soft, velvety, and nutrient-dense, it is perfect for quick pan-frying with caramelized onions, coriander, and warm spices.',
      images: ['/public/products/mutton_liver.png'],
      weightVariants: [
        { weight: 250, label: '250g', price: 20000, sku: 'FML-250' },
        { weight: 500, label: '500g', price: 40000, sku: 'FML-500' },
      ],
      nutritionalInfo: { calories: 139, protein: 20, fat: 5, carbohydrates: 2, per100g: true },
      freshnessTags: ['Iron Rich'],
      isFeatured: true,
      isActive: true,
      tags: ['mutton', 'offal', 'liver'],
    },
    {
      name: 'Fresh Mutton Kidney (Gurda)',
      slug: 'fresh-mutton-kidney-gurda',
      categoryId: cat._id,
      description: 'Fresh mutton kidneys (gurda), meticulously cleaned and prepared. Known for their tender texture and earthy flavor, they are a traditional delicacy best prepared pan-seared with onions, green chilies, and black pepper.',
      images: ['/public/products/mutton_kidney.png'],
      weightVariants: [
        { weight: 250, label: '250g', price: 20000, sku: 'FMK-250' },
        { weight: 500, label: '500g', price: 40000, sku: 'FMK-500' },
      ],
      nutritionalInfo: { calories: 91, protein: 17, fat: 3, carbohydrates: 1, per100g: true },
      freshnessTags: ['Premium Quality'],
      isFeatured: true,
      isActive: true,
      tags: ['mutton', 'offal', 'kidney'],
    },
  ];
  for (const p of products) {
    const product: any = await Product.findOneAndUpdate({ slug: p.slug }, p, {
      upsert: true,
      new: true,
    });
    for (const v of p.weightVariants) {
      await Inventory.findOneAndUpdate(
        { sku: v.sku },
        {
          productId: product._id,
          sku: v.sku,
          weight: v.weight,
          availableQty: 100,
          reorderLevel: 10,
        },
        { upsert: true, new: true },
      );
    }
  }
  await Coupon.findOneAndUpdate(
    { code: 'FIRST50' },
    { code: 'FIRST50', type: 'fixed', value: 5000, minOrderValue: 30000, isActive: true },
    { upsert: true },
  );
  const passwordHash = await bcrypt.hash('admin123', 10);
  await AdminUser.findOneAndUpdate(
    { email: 'admin@meatmeets.in' },
    {
      email: 'admin@meatmeets.in',
      passwordHash,
      name: 'MeatMeets Admin',
      role: 'super_admin',
      isActive: true,
    },
    { upsert: true },
  );
  console.log('Seed completed. Admin: admin@meatmeets.in / admin123');
  process.exit(0);
}
seed();
