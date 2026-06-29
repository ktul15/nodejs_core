import { env } from './env';

export const modules = {
  notifications: env.MODULE_NOTIFICATIONS,
  storage: env.MODULE_STORAGE,
  payments: env.MODULE_PAYMENTS,
  admin: env.MODULE_ADMIN,
} as const;
