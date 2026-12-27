import { z } from 'zod';
import { createOrderSchema } from './order.validator';
export type CreateOrderDto = z.infer<typeof createOrderSchema>['body'];
