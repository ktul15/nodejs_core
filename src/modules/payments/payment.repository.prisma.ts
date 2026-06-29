import type { Payment as PrismaPayment } from '@prisma/client';
import { prisma } from '../../config/prisma';
import type { IPaymentRepository } from './payment.repository';
import type { PaymentEntity, CreatePaymentData, PaymentStatus } from './payment.entity';
import type { PaginatedResult } from '../../shared/repositories/types';

const toEntity = (doc: PrismaPayment): PaymentEntity => ({
  id: doc.id,
  userId: doc.userId,
  stripePaymentIntentId: doc.stripePaymentIntentId,
  amount: doc.amount,
  currency: doc.currency,
  status: doc.status as PaymentStatus,
  metadata: doc.metadata ? (doc.metadata as Record<string, string>) : undefined,
  createdAt: doc.createdAt,
});

export const prismaPaymentRepository: IPaymentRepository = {
  async create(data: CreatePaymentData) {
    const doc = await prisma.payment.create({ data });
    return toEntity(doc);
  },

  async updateStatusByStripeId(stripePaymentIntentId, status) {
    await prisma.payment.updateMany({
      where: { stripePaymentIntentId },
      data: { status },
    });
  },

  async findManyByUser(userId, page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const where = { userId };
    const [docs, total] = await Promise.all([
      prisma.payment.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.payment.count({ where }),
    ]);
    return {
      data: docs.map(toEntity),
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    } satisfies PaginatedResult<PaymentEntity>;
  },

  async countByStatus(status: PaymentStatus) {
    return prisma.payment.count({ where: { status } });
  },
};
