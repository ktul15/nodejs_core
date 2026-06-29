// Change DATABASE_PROVIDER env var to switch implementations. No service changes needed.
import { env } from '../../config/env';
import type { IPaymentRepository } from './payment.repository';

const loadRepository = (): IPaymentRepository => {
  if (env.DATABASE_PROVIDER === 'postgresql') {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return require('./payment.repository.prisma').prismaPaymentRepository as IPaymentRepository;
  }
  // memory: zero-dependency default — runs and tests without an external DB
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  return require('./payment.repository.memory').memoryPaymentRepository as IPaymentRepository;
};

export const paymentRepository: IPaymentRepository = loadRepository();
export type { IPaymentRepository } from './payment.repository';
