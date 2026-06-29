import { userRepositoryContract } from './conformance/userRepository.contract';
import { memoryUserRepository, resetMemoryUsers } from '../src/modules/user/user.repository.memory';

// Always run against the in-memory adapter — zero infrastructure required.
userRepositoryContract({
  name: 'memory',
  getRepo: () => memoryUserRepository,
  reset: () => resetMemoryUsers(),
});

// Opt-in: run the SAME spec against the real Prisma/Postgres adapter.
// Enable in CI (or locally) with a reachable database:
//   DATABASE_URL=postgresql://... RUN_PRISMA_CONFORMANCE=true npm test
const runPrisma = process.env.RUN_PRISMA_CONFORMANCE === 'true' && !!process.env.DATABASE_URL;

if (runPrisma) {
  // Lazy require so PrismaClient is never constructed when the suite is skipped.
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { prismaUserRepository } = require('../src/modules/user/user.repository.prisma');
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { prisma } = require('../src/config/prisma');

  userRepositoryContract({
    name: 'prisma',
    getRepo: () => prismaUserRepository,
    reset: async () => {
      await prisma.user.deleteMany();
    },
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });
} else {
  // eslint-disable-next-line jest/no-disabled-tests
  describe.skip('IUserRepository contract — prisma (set DATABASE_URL + RUN_PRISMA_CONFORMANCE=true)', () => {
    it('skipped: no database configured', () => {
      expect(true).toBe(true);
    });
  });
}
