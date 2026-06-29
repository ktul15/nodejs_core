import { Request, Response, NextFunction } from 'express';
import { env } from '../../config/env';

// One structured access-log line per request, emitted on completion via the
// request-scoped logger (so it carries the requestId). Silent in tests and for
// the /health probe to keep output clean.
export const requestLogger = (req: Request, res: Response, next: NextFunction): void => {
  if (env.NODE_ENV === 'test' || req.path === '/health') return next();

  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
    req.log.info('request', {
      method: req.method,
      path: req.originalUrl,
      status: res.statusCode,
      durationMs: Math.round(durationMs * 100) / 100,
      userId: req.user?.id,
    });
  });

  next();
};
