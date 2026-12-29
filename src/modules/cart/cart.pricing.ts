import { Product } from '../../models/Product.model';
import { getSettings } from '../../models/Settings.model';
import { AppError } from '../../shared/errors/AppError';
import { nextDeliveryDate } from '../../shared/utils/deliveryDate';
import { couponService } from '../coupons/coupon.service';

interface CartContents {
  items: { productId: any; sku: string; quantity: number }[];
  couponCode?: string | null;
}

/** Prices a cart from the current products, settings and coupon. Nothing priced here is stored in the cart. */
export async function priceCart(userId: string, cart: CartContents) {
  const [settings, products] = await Promise.all([
    getSettings(),
    Product.find({ _id: { $in: cart.items.map((i) => i.productId) }, isActive: true }),
  ]);
  const productsById = new Map(products.map((p) => [p.id, p]));

  const items = [];
  const unavailable = [];
  for (const { productId, sku, quantity } of cart.items) {
    const product = productsById.get(String(productId));
    const variant = product?.variants.find((v) => v.sku === sku);
    if (!product || !variant?.isAvailable || variant.stockQty < quantity) {
      unavailable.push({
        productId,
        sku,
        quantity,
        name: product?.name,
        image: product?.images[0],
        label: variant?.label,
        weightGrams: variant?.weightGrams,
        stockQty: variant?.stockQty,
      });
      continue;
    }
    items.push({
      productId,
      sku,
      name: product.name,
      image: product.images[0],
      label: variant.label,
      weightGrams: variant.weightGrams,
      unitPrice: variant.price,
      quantity,
      lineTotal: variant.price * quantity,
    });
  }

  const subtotal = items.reduce((sum, i) => sum + i.lineTotal, 0);
  const deliveryFee =
    !items.length || subtotal >= settings.freeDeliveryAbove ? 0 : settings.deliveryFee;

  let discount = 0;
  let couponError: string | undefined;
  if (cart.couponCode) {
    try {
      ({ discount } = await couponService.validate(userId, cart.couponCode, subtotal));
    } catch (e) {
      if (!(e instanceof AppError)) throw e;
      couponError = e.message;
    }
  }

  return {
    items,
    unavailable,
    couponCode: cart.couponCode ?? undefined,
    couponError,
    subtotal,
    deliveryFee,
    standardDeliveryFee: settings.deliveryFee,
    freeDeliveryAbove: settings.freeDeliveryAbove,
    deliveryDate: nextDeliveryDate(),
    discount,
    total: subtotal + deliveryFee - discount,
  };
}
