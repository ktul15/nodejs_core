import { Request, Response, NextFunction } from 'express';
import { AppError } from '../errors/AppError';
import { reportError } from '../errors/errorReporter';
import { logger } from '../../config/logger';
import { env } from '../../config/env';

export const errorHandler = (
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction
): void => {
  const log = req.log ?? logger;
  const requestId = req.id;

  if (err instanceof AppError) {
    log.warn('Handled error', { code: err.code, status: err.statusCode, message: err.message });
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
      code: err.code,
      requestId,
    });
    return;
  }

  // Unexpected: log with full stack and forward to the error sink (Sentry, etc.).
  log.error('Unexpected error', { err, path: req.path, method: req.method });
  reportError(err, { requestId, path: req.path, method: req.method });

  res.status(500).json({
    success: false,
    message: env.NODE_ENV === 'production' ? 'Internal server error' : err.message,
    code: 'INTERNAL_ERROR',
    requestId,
  });
};
