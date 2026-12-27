import { z } from 'zod';
import { PAYMENT_METHODS } from '../../shared/constants/paymentMethods';
export const createOrderSchema = z.object({
  body: z.object({
    addressId: z.string(),
    paymentMethod: z.enum(PAYMENT_METHODS),
    notes: z.string().max(500).optional(),
  }),
});
