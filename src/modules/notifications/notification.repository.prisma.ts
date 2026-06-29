import type { Notification as PrismaNotification } from '@prisma/client';
import { prisma } from '../../config/prisma';
import type { INotificationRepository } from './notification.repository';
import type { NotificationEntity, CreateNotificationData } from './notification.entity';
import type { PaginatedResult } from '../../shared/repositories/types';

const toEntity = (doc: PrismaNotification): NotificationEntity => ({
  id: doc.id,
  userId: doc.userId,
  title: doc.title,
  body: doc.body,
  data: doc.data ? (doc.data as Record<string, string>) : undefined,
  isRead: doc.isRead,
  createdAt: doc.createdAt,
});

export const prismaNotificationRepository: INotificationRepository = {
  async create(data: CreateNotificationData) {
    const doc = await prisma.notification.create({ data });
    return toEntity(doc);
  },

  async findManyByUser(userId, page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const where = { userId };
    const [docs, total] = await Promise.all([
      prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.notification.count({ where }),
    ]);
    return {
      data: docs.map(toEntity),
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    } satisfies PaginatedResult<NotificationEntity>;
  },

  async markAsRead(notificationId, userId) {
    await prisma.notification.updateMany({
      where: { id: notificationId, userId },
      data: { isRead: true },
    });
  },
};
