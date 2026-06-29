import crypto from 'crypto';
import type { INotificationRepository } from './notification.repository';
import type { NotificationEntity, CreateNotificationData } from './notification.entity';
import type { PaginatedResult } from '../../shared/repositories/types';

const store = new Map<string, NotificationEntity>();

/** Clears all in-memory notifications. Used by the test harness between cases. */
export const resetMemoryNotifications = (): void => {
  store.clear();
};

export const memoryNotificationRepository: INotificationRepository = {
  async create(data: CreateNotificationData) {
    const notification: NotificationEntity = {
      id: crypto.randomUUID(),
      userId: data.userId,
      title: data.title,
      body: data.body,
      data: data.data,
      isRead: false,
      createdAt: new Date(),
    };
    store.set(notification.id, notification);
    return { ...notification };
  },

  async findManyByUser(userId, page = 1, limit = 20) {
    const rows = [...store.values()]
      .filter(n => n.userId === userId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    const total = rows.length;
    const skip = (page - 1) * limit;
    return {
      data: rows.slice(skip, skip + limit).map(n => ({ ...n })),
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    } satisfies PaginatedResult<NotificationEntity>;
  },

  async markAsRead(notificationId, userId) {
    const n = store.get(notificationId);
    if (n && n.userId === userId) n.isRead = true;
  },
};
