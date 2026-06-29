import type { NotificationEntity, CreateNotificationData } from './notification.entity';
import type { PaginatedResult } from '../../shared/repositories/types';

export interface INotificationRepository {
  create(data: CreateNotificationData): Promise<NotificationEntity>;
  findManyByUser(
    userId: string,
    page?: number,
    limit?: number
  ): Promise<PaginatedResult<NotificationEntity>>;
  markAsRead(notificationId: string, userId: string): Promise<void>;
}
