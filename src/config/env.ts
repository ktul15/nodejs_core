import { z } from 'zod';

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'staging', 'production', 'test']).default('development'),
    PORT: z.string().default('3000'),
    APP_NAME: z.string(),
    FRONTEND_URL: z.string().default('http://localhost:3001'),
    // Comma-separated CORS allowlist. Empty -> falls back to FRONTEND_URL only.
    CORS_ORIGINS: z.string().optional(),
    // Express `trust proxy` value: hop count ("1"), "loopback"/subnet/CSV, or true/false.
    // Unset = off (safe for local / no proxy). Set per deploy. See app.ts.
    TRUST_PROXY: z.string().optional(),

    DATABASE_PROVIDER: z.enum(['memory', 'postgresql']).default('memory'),
    DATABASE_URL: z.string().optional(),

    JWT_ACCESS_SECRET: z.string().min(32),
    JWT_REFRESH_SECRET: z.string().min(32),
    JWT_ACCESS_EXPIRY: z.string().default('15m'),
    JWT_REFRESH_EXPIRY: z.string().default('7d'),

    SMTP_HOST: z.string(),
    SMTP_PORT: z.string(),
    SMTP_USER: z.string(),
    SMTP_PASS: z.string(),
    EMAIL_FROM: z.string().email(),

    AWS_REGION: z.string().optional(),
    AWS_ACCESS_KEY_ID: z.string().optional(),
    AWS_SECRET_ACCESS_KEY: z.string().optional(),
    AWS_S3_BUCKET: z.string().optional(),

    FIREBASE_PROJECT_ID: z.string().optional(),
    FIREBASE_PRIVATE_KEY: z.string().optional(),
    FIREBASE_CLIENT_EMAIL: z.string().optional(),

    STRIPE_SECRET_KEY: z.string().optional(),
    STRIPE_WEBHOOK_SECRET: z.string().optional(),

    MODULE_DOCS: z.string().default('true').transform(v => v === 'true'),
    MODULE_NOTIFICATIONS: z.string().default('true').transform(v => v === 'true'),
    MODULE_STORAGE: z.string().default('true').transform(v => v === 'true'),
    MODULE_PAYMENTS: z.string().default('true').transform(v => v === 'true'),
    MODULE_ADMIN: z.string().default('true').transform(v => v === 'true'),
  })
  .superRefine((data, ctx) => {
    if (data.DATABASE_PROVIDER === 'postgresql' && !data.DATABASE_URL) {
      ctx.addIssue({
        code: 'custom',
        message: 'DATABASE_URL is required when DATABASE_PROVIDER=postgresql',
        path: ['DATABASE_URL'],
      });
    }
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment variables:');
  console.error(parsed.error.format());
  process.exit(1);
}

export const env = parsed.data;
