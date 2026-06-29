// Change DATABASE_PROVIDER env var to switch implementations. No service changes needed.
import { env } from '../../config/env';
import type { INotificationRepository } from './notification.repository';

const loadRepository = (): INotificationRepository => {
  if (env.DATABASE_PROVIDER === 'postgresql') {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return require('./notification.repository.prisma').prismaNotificationRepository as INotificationRepository;
  }
  // memory: zero-dependency default — runs and tests without an external DB
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  return require('./notification.repository.memory').memoryNotificationRepository as INotificationRepository;
};

export const notificationRepository: INotificationRepository = loadRepository();
export type { INotificationRepository } from './notification.repository';
