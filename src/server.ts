import 'dotenv/config';
import { env } from './config/env';
import { logger } from './config/logger';
import app from './app';

const start = async () => {
  // memory: nothing to connect. postgresql: Prisma connects lazily on first query.

  const server = app.listen(Number(env.PORT), () => {
    logger.info(`${env.APP_NAME} running on port ${env.PORT} [${env.NODE_ENV}]`);
  });

  // Drain in-flight requests on shutdown, then release resources. If a request
  // hangs, force-exit after SHUTDOWN_TIMEOUT_MS so a stuck connection can't wedge
  // a rolling deploy.
  const SHUTDOWN_TIMEOUT_MS = 10_000;
  let shuttingDown = false;

  const shutdown = async (signal: string) => {
    if (shuttingDown) return; // ignore repeated signals
    shuttingDown = true;
    logger.info(`${signal} received. Draining connections...`);

    const forceExit = setTimeout(() => {
      logger.error(`Shutdown exceeded ${SHUTDOWN_TIMEOUT_MS}ms, forcing exit`);
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS);
    forceExit.unref(); // don't keep the event loop alive on the timer alone

    server.close(async () => {
      try {
        if (env.DATABASE_PROVIDER === 'postgresql') {
          const { prisma } = await import('./config/prisma');
          await prisma.$disconnect();
        }
        logger.info('Server closed cleanly');
        process.exit(0);
      } catch (err) {
        logger.error('Error during shutdown', err);
        process.exit(1);
      }
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
};

start().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
