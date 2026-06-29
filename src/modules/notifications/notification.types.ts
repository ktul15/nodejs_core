export interface SendNotificationOptions {
  userId: string;
  title: string;
  body: string;
  data?: Record<string, string>;
}

export type { NotificationEntity, CreateNotificationData } from './notification.entity';
