import rateLimit from 'express-rate-limit';
import { env } from '../../config/env';

// SCALING NOTE — these use express-rate-limit's default in-memory store, so counters
// live in this process's heap. Single instance only:
//   - Behind a proxy/LB you MUST set the TRUST_PROXY env (see app.ts) or every client
//     is keyed by the proxy IP (one shared bucket). Do NOT use a blanket `true` — it
//     lets clients spoof X-Forwarded-For and bypass the limiter; use a hop count.
//   - With >1 replica each process has its own counters, so the effective limit is
//     ~N× the configured max and restarts reset the window. Swap in a shared store
//     (`rate-limit-redis`) or rate-limit at the edge (CDN/API gateway) when scaling out.
// Per-account brute-force lockout is separate and DB-backed (Prisma), so it stays
// correct across replicas — see src/modules/user/user.repository.ts.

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
