// Aggregates the reset hooks of every in-memory repository so tests (or a dev
// reset endpoint) can wipe the whole store in one call.
import { resetMemoryUsers } from '../../modules/user/user.repository.memory';
import { resetMemoryPayments } from '../../modules/payments/payment.repository.memory';
import { resetMemoryNotifications } from '../../modules/notifications/notification.repository.memory';

export const resetMemoryDb = (): void => {
  resetMemoryUsers();
  resetMemoryPayments();
  resetMemoryNotifications();
};
