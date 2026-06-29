import { env } from '../config/env';
import { logger } from '../config/logger';

export interface HealthResult {
  ok: boolean;
  db: 'up' | 'down';
}

/**
 * Liveness + datastore readiness. For Postgres this issues a real `SELECT 1`;
 * for the in-process memory adapter there's nothing to reach, so it's always up.
 * Never throws — a failed ping resolves to `{ ok: false }`.
 */
export const checkHealth = async (): Promise<HealthResult> => {
  if (env.DATABASE_PROVIDER !== 'postgresql') {
    return { ok: true, db: 'up' };
  }

  try {
    // Imported lazily so memory mode never constructs a PrismaClient.
    const { prisma } = await import('../config/prisma');
    await prisma.$queryRaw`SELECT 1`;
    return { ok: true, db: 'up' };
  } catch (error) {
    logger.error('Health check: database ping failed', error);
    return { ok: false, db: 'down' };
  }
};
