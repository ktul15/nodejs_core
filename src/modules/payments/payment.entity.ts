export type PaymentStatus = 'pending' | 'succeeded' | 'failed' | 'refunded';

export interface PaymentEntity {
  id: string;
  userId: string;
  stripePaymentIntentId: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  metadata?: Record<string, string>;
  createdAt: Date;
}

export interface CreatePaymentData {
  userId: string;
  stripePaymentIntentId: string;
  amount: number;
  currency?: string;
  status?: PaymentStatus;
  metadata?: Record<string, string>;
}
