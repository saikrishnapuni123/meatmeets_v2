import { z } from 'zod';
export const addCartItemSchema = z.object({
  body: z.object({ productId: z.string(), sku: z.string(), quantity: z.number().int().min(1).max(20) }),
});
