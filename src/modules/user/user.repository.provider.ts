// Change DATABASE_PROVIDER env var to switch implementations. No service changes needed.
import { env } from '../../config/env';
import type { IUserRepository } from './user.repository';

const loadRepository = (): IUserRepository => {
  if (env.DATABASE_PROVIDER === 'postgresql') {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return require('./user.repository.prisma').prismaUserRepository as IUserRepository;
  }
  // memory: zero-dependency default — runs and tests without an external DB
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  return require('./user.repository.memory').memoryUserRepository as IUserRepository;
};

export const userRepository: IUserRepository = loadRepository();
export type { IUserRepository } from './user.repository';
