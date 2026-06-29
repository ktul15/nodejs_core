import rateLimit from 'express-rate-limit';
import { env } from '../../config/env';

// Limiters share process-wide state keyed by IP, which makes test runs flaky
// (every request counts against the same window). Disable them under test.
const skipInTest = (): boolean => env.NODE_ENV === 'test';

export const globalRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: { success: false, message: 'Too many requests', code: 'RATE_LIMITED' },
  standardHeaders: true,
  legacyHeaders: false,
  skip: skipInTest,
});

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { success: false, message: 'Too many auth attempts', code: 'RATE_LIMITED' },
  skip: skipInTest,
});
