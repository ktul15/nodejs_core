import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env';
import { globalRateLimiter } from './shared/middleware/rateLimiter';
import { requestContext } from './shared/middleware/requestContext';
import { requestLogger } from './shared/middleware/requestLogger';
import { errorHandler } from './shared/middleware/errorHandler';
import { checkHealth } from './shared/health';

import authRoutes from './modules/auth/auth.routes';
import userRoutes from './modules/user/user.routes';
import adminRoutes from './modules/admin/admin.routes';

let notificationRoutes: express.Router | null = null;
let storageRoutes: express.Router | null = null;
let paymentRoutes: express.Router | null = null;

if (env.MODULE_NOTIFICATIONS) {
  notificationRoutes = require('./modules/notifications/notification.routes').default;
}
if (env.MODULE_STORAGE) {
  storageRoutes = require('./modules/storage/storage.routes').default;
}
if (env.MODULE_PAYMENTS) {
  paymentRoutes = require('./modules/payments/payment.routes').default;
}

const app = express();

// Trust proxy — REQUIRED for correct client IPs (req.ip, rate limiting) behind a
// proxy/LB, but security-sensitive: a blanket `true` lets clients spoof
// X-Forwarded-For and bypass the rate limiter, so it's off by default and set
// explicitly per deploy. TRUST_PROXY accepts: a hop count ("1" for most PaaS),
// "loopback"/a subnet/CSV, or "true"/"false".
if (env.TRUST_PROXY) {
  const v = env.TRUST_PROXY.trim();
  const setting: boolean | number | string =
    v === 'true' ? true : v === 'false' ? false : /^\d+$/.test(v) ? Number(v) : v;
  app.set('trust proxy', setting);
}

// CORS allowlist: explicit CORS_ORIGINS, or just the frontend origin by default.
// Requests with no Origin header (curl, server-to-server, same-origin) are allowed.
const corsOrigins =
  env.CORS_ORIGINS?.split(',')
    .map(o => o.trim())
    .filter(Boolean) ?? [];
const allowedOrigins = corsOrigins.length > 0 ? corsOrigins : [env.FRONTEND_URL];

// Stripe webhook needs raw body — must be before express.json()
if (env.MODULE_PAYMENTS) {
  app.use('/api/payments/webhook', express.raw({ type: 'application/json' }));
}

app.use(requestContext); // assign request id + per-request logger first
app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
      callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
  })
);
app.use(express.json());
app.use(requestLogger);
app.use(globalRateLimiter);

app.get('/health', async (_req, res) => {
  const health = await checkHealth();
  res.status(health.ok ? 200 : 503).json({
    status: health.ok ? 'ok' : 'degraded',
    app: env.APP_NAME,
    provider: env.DATABASE_PROVIDER,
    db: health.db,
  });
});

// API docs: Swagger UI at /docs, raw spec at /docs.json. Generated from the Zod
// request validators, so the contract can't drift from what the server enforces.
if (env.MODULE_DOCS) {
  const swaggerUi = require('swagger-ui-express');
  const { buildOpenApiDocument } = require('./docs/openapi');
  const spec = buildOpenApiDocument();
  app.get('/docs.json', (_req: express.Request, res: express.Response) => res.json(spec));
  app.use('/docs', swaggerUi.serve, swaggerUi.setup(spec));
}

app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
if (env.MODULE_ADMIN) app.use('/api/admin', adminRoutes);
if (notificationRoutes) app.use('/api/notifications', notificationRoutes);
if (storageRoutes) app.use('/api/storage', storageRoutes);
if (paymentRoutes) app.use('/api/payments', paymentRoutes);

app.use((req, res) => {
  res
    .status(404)
    .json({ success: false, message: 'Route not found', code: 'NOT_FOUND', requestId: req.id });
});

// Must be last
app.use(errorHandler);

export default app;
