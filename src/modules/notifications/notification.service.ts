import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import type { App } from 'firebase-admin/app';
import { env } from '../../config/env';
import { logger } from '../../config/logger';
import { userRepository } from '../user/user.repository.provider';
import { notificationRepository } from './notification.repository.provider';
import { SendNotificationOptions } from './notification.types';

let firebaseApp: App | null = null;

const getApp = (): App => {
  if (!firebaseApp) {
    if (!env.FIREBASE_PROJECT_ID || !env.FIREBASE_PRIVATE_KEY || !env.FIREBASE_CLIENT_EMAIL) {
      throw new Error('Firebase not configured');
    }
    if (getApps().length === 0) {
      firebaseApp = initializeApp({
        credential: cert({
          projectId: env.FIREBASE_PROJECT_ID,
          privateKey: env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
          clientEmail: env.FIREBASE_CLIENT_EMAIL,
        }),
      });
    } else {
      firebaseApp = getApps()[0];
    }
  }
  return firebaseApp!;
};

export const notificationService = {
  async sendToUser({ userId, title, body, data }: SendNotificationOptions): Promise<void> {
    if (!env.MODULE_NOTIFICATIONS) return;

    const fcmTokens = await userRepository.getFcmTokens(userId);
    if (fcmTokens.length === 0) return;

    await notificationRepository.create({ userId, title, body, data });

    const messaging = getMessaging(getApp());
    const invalidTokens: string[] = [];

    await Promise.allSettled(
      fcmTokens.map(async token => {
        try {
          await messaging.send({
            token,
            notification: { title, body },
            ...(data && { data }),
          });
        } catch (error: unknown) {
          const fcmError = error as { code?: string };
          if (
            fcmError.code === 'messaging/invalid-registration-token' ||
            fcmError.code === 'messaging/registration-token-not-registered'
          ) {
            invalidTokens.push(token);
          } else {
            logger.error('FCM send error', error);
          }
        }
      })
    );

    if (invalidTokens.length > 0) {
      await userRepository.removeInvalidFcmTokens(userId, invalidTokens);
    }
  },

  async sendToMultipleUsers(
    userIds: string[],
    options: Omit<SendNotificationOptions, 'userId'>
  ): Promise<void> {
    await Promise.allSettled(userIds.map(userId => this.sendToUser({ userId, ...options })));
  },

  async getUserNotifications(userId: string, page = 1, limit = 20) {
    return notificationRepository.findManyByUser(userId, page, limit);
  },

  async markAsRead(notificationId: string, userId: string): Promise<void> {
    await notificationRepository.markAsRead(notificationId, userId);
  },
};
