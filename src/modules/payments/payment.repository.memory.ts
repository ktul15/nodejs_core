import crypto from 'crypto';
import type { IPaymentRepository } from './payment.repository';
import type { PaymentEntity, CreatePaymentData, PaymentStatus } from './payment.entity';
import type { PaginatedResult } from '../../shared/repositories/types';

const store = new Map<string, PaymentEntity>();

/** Clears all in-memory payments. Used by the test harness between cases. */
export const resetMemoryPayments = (): void => {
  store.clear();
};

export const memoryPaymentRepository: IPaymentRepository = {
  async create(data: CreatePaymentData) {
    const payment: PaymentEntity = {
      id: crypto.randomUUID(),
      userId: data.userId,
      stripePaymentIntentId: data.stripePaymentIntentId,
      amount: data.amount,
      currency: data.currency ?? 'usd',
      status: data.status ?? 'pending',
      metadata: data.metadata,
      createdAt: new Date(),
    };
    store.set(payment.id, payment);
    return { ...payment };
  },

  async updateStatusByStripeId(stripePaymentIntentId, status) {
    for (const p of store.values()) {
      if (p.stripePaymentIntentId === stripePaymentIntentId) {
        p.status = status;
        return;
      }
    }
  },

  async findManyByUser(userId, page = 1, limit = 20) {
    const rows = [...store.values()]
      .filter(p => p.userId === userId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    const total = rows.length;
    const skip = (page - 1) * limit;
    return {
      data: rows.slice(skip, skip + limit).map(p => ({ ...p })),
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    } satisfies PaginatedResult<PaymentEntity>;
  },

  async countByStatus(status: PaymentStatus) {
    let n = 0;
    for (const p of store.values()) if (p.status === status) n++;
    return n;
  },
};
