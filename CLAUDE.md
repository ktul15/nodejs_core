# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A production-oriented **Express 5 + TypeScript** backend, scaffolded and live in `src/`. It is database-agnostic at the data layer: business logic depends on **repository interfaces**, and a concrete adapter is chosen at startup via `DATABASE_PROVIDER`.

> `nodejs-backend-boilerplate.md` is a companion **architecture & setup reference**. The code in `src/` is the source of truth; if they ever disagree, fix the doc.

## Commands

```bash
npm run dev               # ts-node-dev, src/server.ts
npm run build             # tsc -> dist/
npm start                 # node dist/server.js
npm test                  # jest (runs against the in-memory adapter; no DB needed)
npm run test:conformance  # run the repository contract against the real Prisma adapter (needs DATABASE_URL)
npm run typecheck         # tsc --noEmit
npm run prisma:generate   # regenerate Prisma client after editing prisma/schema.prisma
npm run prisma:migrate    # prisma migrate dev (Postgres only)
docker compose up --build -d  # full stack: postgres -> migrate -> app (see Dockerfile/docker-compose.yml)
docker compose up -d postgres # just local Postgres; run the app on the host
```

**Node ≥ 20 is required** (jest 30's resolver uses `module.isBuiltin`, absent in Node < 18.6). An `.nvmrc` pins 20 and `package.json#engines` enforces `>=20`. If `npm test` dies with "Module ts-jest not found", you're on the wrong Node — `nvm use`.

## Stack

Express 5 · TypeScript (strict) · Zod · JWT (access + refresh) · Winston · Nodemailer · AWS S3 · Firebase FCM · Stripe · Jest + Supertest. Persistence: **in-memory** (default) or **Prisma + PostgreSQL** (production).

## Data layer — repository pattern + providers

This is the most important thing to understand before touching a module.

- **Services never import a database.** They import `*.repository.provider`, which exposes a single object typed by the module's repository **interface** (`*.repository.ts`).
- Two adapters implement each interface:
  - `*.repository.memory.ts` — in-process store. **Default.** Zero infra; used for dev, demos, and the test suite. Non-persistent — **never production.**
  - `*.repository.prisma.ts` — Prisma/PostgreSQL. Production.
- `DATABASE_PROVIDER` (`memory` | `postgresql`, default `memory`) selects the adapter in each `*.repository.provider.ts`.
- Data crosses the boundary as plain **entities** (`*.entity.ts`) — never Mongoose docs or Prisma models. Entities never contain secrets (password, refresh tokens, reset tokens).

**To add a persisted field**, change all four in lockstep, or the conformance test will fail:
1. `*.entity.ts` (the shape services see)
2. `*.repository.ts` (interface, if a new method)
3. `*.repository.memory.ts` **and** `*.repository.prisma.ts` (both adapters)
4. `prisma/schema.prisma`, then `npm run prisma:generate`

## Critical patterns

- **Errors**: throw `AppError` subclasses from `src/shared/errors/AppError.ts` (`NotFoundError`, `UnauthorizedError`, `ForbiddenError`, `ValidationError`, `ConflictError`). Never raw `Error` in business logic.
- **Responses**: `sendSuccess` / `sendCreated` from `src/shared/utils/response.ts`. Shape: `{ success, message, data?, meta? }`.
- **Async controllers**: wrap in `asyncHandler` (`src/shared/utils/asyncHandler.ts`) — no try/catch.
- **Input**: validate with `validate(zodSchema)` middleware before the controller.
- **RBAC**: `src/modules/rbac/roles.config.ts` is the single source of truth (`user`, `admin`, `super_admin`). Guard routes with `requireRole(...)` / `requirePermission(...)`. Add a role only by editing that file.

## Auth & security model

- **Registration is decoupled from login.** `POST /api/auth/register` returns `202` with an identical message whether or not the email exists (no account enumeration) and **issues no tokens**. New email → verification email; existing email → "account already exists" email. Users log in after verifying.
- **Login requires a verified email.** Valid credentials for an unverified account return `403 EMAIL_NOT_VERIFIED` (checked after the password, so it leaks nothing to non-owners).
- **JWT**: short-lived access + rotating refresh, each carrying a random `jti` so no two tokens collide. On refresh the old token is removed and a new one added; refresh tokens are **capped at `MAX_REFRESH_TOKENS_PER_USER` (10)** per user (oldest evicted). On password reset, all refresh tokens are cleared.
- **Refresh-token reuse detection**: presenting a validly-signed refresh token that is no longer active (already rotated away) is treated as theft — **all** of that user's sessions are revoked.
- **Tokens at rest**: email-verification and password-reset tokens are stored as **SHA-256 hashes**; the raw token is only emailed. Verification tokens expire in 24h, reset tokens in 10 minutes.
- **Brute-force lockout**: `MAX_FAILED_LOGIN_ATTEMPTS` (5) failed logins lock the account for `LOGIN_LOCK_WINDOW_MS` (15 min). Constants live in `src/modules/user/user.repository.ts`.
- **Password policy** (`auth.schema.ts`): 8–128 chars, must include lower + upper + digit.
- **Rate limiting**: `globalRateLimiter` + `authRateLimiter`; both **skip when `NODE_ENV=test`** (shared IP-keyed state makes tests flaky otherwise). **In-memory store — single-instance only** (see Known limitations).
- **Email failures are non-fatal** — `emailService` swallows and logs them.
- `env.ts` **crash-fasts**: invalid/missing env → `process.exit(1)` via Zod `safeParse`.

## Module toggles

Features are toggled by env, not by deleting code. In `src/app.ts`, routes are `require()`d and mounted only when the flag is true.

| Env var | Module |
|---|---|
| `MODULE_DOCS` | Swagger UI at `/docs` + raw OpenAPI at `/docs.json` |
| `MODULE_NOTIFICATIONS` | Firebase FCM + notification routes |
| `MODULE_STORAGE` | AWS S3 + storage routes |
| `MODULE_PAYMENTS` | Stripe + payment routes |
| `MODULE_ADMIN` | Admin routes |

**Stripe webhook**: `/api/payments/webhook` uses `express.raw({ type: 'application/json' })` and is registered **before** `express.json()` in `app.ts`.

## Testing

- The suite runs against the **in-memory adapter** (`DATABASE_PROVIDER=memory`) — no external database. `tests/env.setup.ts` sets env; `tests/setup.ts` resets the in-memory store in `afterEach` via `resetMemoryDb()`.
- **Repository conformance** (`tests/user.repository.conformance.test.ts` + `tests/conformance/userRepository.contract.ts`): one behavioural spec run against **every** adapter, so memory and Prisma can't silently diverge. Memory runs always; Prisma runs when `DATABASE_URL` is set and `RUN_PRISMA_CONFORMANCE=true` (CI spins Postgres — see `.github/workflows/ci.yml`). Extend the same harness to payments/notifications as needed.
- Run serially (`--runInBand`). Tests live in `tests/`, match `**/*.test.ts`.

## Health

`GET /health` pings the active datastore (`SELECT 1` on Postgres; always up for memory) and returns `200` `{ status: 'ok', provider, db: 'up' }` or `503` `{ status: 'degraded', db: 'down' }`. Wire load-balancer/readiness probes to it. See `src/shared/health.ts`.

## API docs

`MODULE_DOCS` (default on) serves **Swagger UI at `/docs`** and the raw spec at **`/docs.json`**. The document is built in `src/docs/openapi.ts`: request-body schemas are generated from the **same Zod validators** the routes enforce (`z.toJSONSchema`), so the docs can't drift from the real contract. When you add an endpoint, add its path entry there and reuse the route's Zod schema — no separate `@swagger` decorations to maintain. Disable in prod with `MODULE_DOCS=false` if you don't want the spec public.

## Graceful shutdown

`src/server.ts` traps `SIGTERM`/`SIGINT`, stops accepting new connections, and lets in-flight requests finish (`server.close`) before disconnecting Prisma. A `SHUTDOWN_TIMEOUT_MS` (10s) watchdog force-exits if a request hangs, and repeated signals are ignored — so a stuck connection can't wedge a rolling deploy.

## Observability

- **Request IDs** — `requestContext` (first middleware) assigns each request an id (honoring an inbound `X-Request-Id`), exposes it as `req.id`, returns it in the `X-Request-Id` response header, and attaches a request-scoped logger `req.log` (a winston child tagged with `requestId`). Use `req.log` inside handlers so lines correlate.
- **Structured access log** — `requestLogger` emits one line per request on completion (method, path, status, duration, userId) via `req.log`. Silent under `NODE_ENV=test` and for `/health`. Logs are JSON in production, pretty in dev (`src/config/logger.ts`).
- **Error responses carry `requestId`** — both `AppError`s and 404s include it, so a user can quote it in support.
- **Error sink** — unexpected (non-`AppError`) errors are logged with their stack and forwarded to a pluggable reporter (`src/shared/errors/errorReporter.ts`), a no-op by default. Enable Sentry/Datadog with one call at startup: `setErrorReporter((err, ctx) => Sentry.captureException(err, { extra: ctx }))`.

## Known limitations (intentionally open)

- The in-memory adapter is **non-persistent and single-process** — dev/test/demo only.
- **Rate limiters use an in-memory store (`src/shared/middleware/rateLimiter.ts`).** Counters live in the process heap, so they're correct for a single instance only. Two caveats when scaling: (1) behind a proxy/LB, set the `TRUST_PROXY` env (a hop count like `1`, not a blanket `true` — `true` lets clients spoof `X-Forwarded-For` and bypass the limiter) or every client is keyed by the proxy IP; (2) with >1 replica each process counts independently, so the effective limit is ~N× the configured `max` and restarts reset the window. Fix by swapping in a shared store (`rate-limit-redis`) or rate-limiting at the edge (CDN/API gateway). Note the **per-account brute-force lockout is DB-backed** (Prisma) and stays correct across replicas — only the IP rate limiter is affected.
