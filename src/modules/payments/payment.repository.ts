import type { PaymentEntity, CreatePaymentData, PaymentStatus } from './payment.entity';
import type { PaginatedResult } from '../../shared/repositories/types';

export interface IPaymentRepository {
  create(data: CreatePaymentData): Promise<PaymentEntity>;
  updateStatusByStripeId(stripePaymentIntentId: string, status: PaymentStatus): Promise<void>;
  findManyByUser(
    userId: string,
    page?: number,
    limit?: number
  ): Promise<PaginatedResult<PaymentEntity>>;
  countByStatus(status: PaymentStatus): Promise<number>;
}
