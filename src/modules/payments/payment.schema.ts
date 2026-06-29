import { z } from 'zod';

export const createPaymentIntentSchema = z.object({
  amount: z.number().positive(),
  currency: z.string().length(3).default('usd'),
  metadata: z.record(z.string(), z.string()).optional(),
});
