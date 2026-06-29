export interface NotificationEntity {
  id: string;
  userId: string;
  title: string;
  body: string;
  data?: Record<string, string>;
  isRead: boolean;
  createdAt: Date;
}

export interface CreateNotificationData {
  userId: string;
  title: string;
  body: string;
  data?: Record<string, string>;
}
