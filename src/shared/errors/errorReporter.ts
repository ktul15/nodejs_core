import { logger } from '../../config/logger';

export type ErrorReporter = (error: Error, context?: Record<string, unknown>) => void;

// No-op by default — unexpected errors are still logged. To ship them somewhere,
// call setErrorReporter() once at startup, e.g. in server.ts:
//   import * as Sentry from '@sentry/node';
//   setErrorReporter((err, ctx) => Sentry.captureException(err, { extra: ctx }));
let reporter: ErrorReporter | null = null;

export const setErrorReporter = (fn: ErrorReporter | null): void => {
  reporter = fn;
};

export const reportError = (error: Error, context: Record<string, unknown> = {}): void => {
  if (!reporter) return;
  try {
    reporter(error, context);
  } catch (err) {
    logger.error('Error reporter threw', { err });
  }
};
