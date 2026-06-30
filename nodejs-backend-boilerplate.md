# Node.js Backend — Architecture & Setup Reference

> This document describes the **current** architecture of the code in `src/`. It supersedes the original phased Mongoose tutorial: the codebase has since moved to a database-agnostic **repository pattern** with selectable providers (in-memory + Prisma/PostgreSQL), and Mongoose has been removed. `CLAUDE.md` is the short version; this is the long one.

---

## Stack

| Layer | Technology |
|---|---|
| Runtime | Node.js **≥ 20** |
| Framework | Express 5 |
| Language | TypeScript (strict) |
| Persistence | In-memory (default) **or** Prisma + PostgreSQL |
| Auth | JWT (access + refresh, rotating) |
| Validation | Zod |
| File storage | AWS S3 (abstracted service) |
| Push | Firebase Cloud Messaging |
| Payments | Stripe |
| Email | Nodemailer (SMTP-agnostic) |
| Logging | Winston |
| Testing | Jest + Supertest |

Node ≥ 20 is non-negotiable: jest 30's resolver calls `module.isBuiltin`, which doesn't exist before Node 18.6. `.nvmrc` pins 20; `package.json#engines` enforces it.

---

## Core idea: depend on contracts, not databases

Business logic (services, controllers, middleware) never imports a database client. It imports a **repository interface**. A concrete **adapter** is selected at startup by `DATABASE_PROVIDER`:

- `memory` — in-process store. **Default.** No infrastructure. Powers dev, demos, and the entire test suite. Non-persistent; never production.
- `postgresql` — Prisma + PostgreSQL. Production.

Adding a third backend later means writing one adapter that satisfies the interface — no service changes.

### Folder structure

```
/
├── prisma/
│   └── schema.prisma                 # Postgres schema (User, Notification, Payment)
├── src/
│   ├── config/
│   │   ├── env.ts                    # Zod-validated env; crash-fast
│   │   ├── logger.ts                 # Winston
│   │   ├── prisma.ts                 # PrismaClient singleton (lazy)
│   │   └── modules.ts                # Feature-toggle snapshot
│   ├── modules/
│   │   ├── auth/                     # controller, service, routes, schema, types
│   │   ├── user/
│   │   │   ├── user.entity.ts        # UserEntity (the shape services see)
│   │   │   ├── user.repository.ts    # IUserRepository + constants
│   │   │   ├── user.repository.memory.ts
│   │   │   ├── user.repository.prisma.ts
│   │   │   ├── user.repository.provider.ts   # picks adapter via DATABASE_PROVIDER
│   │   │   ├── user.service.ts  user.controller.ts  user.routes.ts  …
│   │   ├── rbac/                     # roles.config.ts, middleware
│   │   ├── notifications/  storage/  payments/  admin/
│   └── shared/
│       ├── middleware/               # authenticate, errorHandler, rateLimiter, validate, requestLogger
│       ├── errors/                   # AppError + subclasses, errorCodes
│       ├── repositories/             # types (PaginatedResult, FindManyOptions), memory.ts (test reset)
│       ├── services/                 # email.service.ts
│       └── utils/                    # asyncHandler, response, pagination
├── tests/
│   ├── env.setup.ts                  # forces DATABASE_PROVIDER=memory + test env
│   ├── setup.ts                      # resets in-memory store afterEach
│   ├── auth.test.ts
│   ├── user.repository.conformance.test.ts
│   └── conformance/userRepository.contract.ts
└── .github/workflows/ci.yml          # typecheck + memory tests + Postgres conformance
```

### Module anatomy

Each feature module owns: `*.controller.ts`, `*.service.ts`, `*.routes.ts`, `*.schema.ts` (Zod), `*.types.ts`, `*.entity.ts`, and the repository quartet (`*.repository.ts` interface + `.memory` + `.prisma` + `.provider`). Controllers call services; services contain logic and call the repository; repositories talk to a database. No layer skips another.

### The repository interface (excerpt)

`src/modules/user/user.repository.ts` is the contract both adapters implement:

```ts
export const MAX_REFRESH_TOKENS_PER_USER = 5;
export const MAX_FAILED_LOGIN_ATTEMPTS = 5;
export const LOGIN_LOCK_WINDOW_MS = 15 * 60 * 1000;

export interface IUserRepository {
  findById(id): Promise<UserEntity | null>;
  findByEmail(email): Promise<UserEntity | null>;
  create(data: CreateUserData): Promise<UserEntity>;
  verifyCredentials(email, password): Promise<UserEntity | null>;
  addRefreshToken(userId, token): Promise<void>;   // capped, oldest evicted
  getLockStatus(email): Promise<LockStatus | null>; // brute-force lockout
  recordFailedLogin(email): Promise<void>;
  // … verification, password reset, FCM, listing/admin
}
```

### Adding a persisted field

Change these together, or the conformance test fails:

1. `*.entity.ts` — the entity shape.
2. `*.repository.ts` — the interface (if adding a method).
3. **Both** `*.repository.memory.ts` and `*.repository.prisma.ts`.
4. `prisma/schema.prisma`, then `npm run prisma:generate`.

---

## Cross-cutting patterns

- **Errors** — throw `AppError` subclasses (`NotFoundError`, `UnauthorizedError`, `ForbiddenError`, `ValidationError`, `ConflictError`). The global `errorHandler` maps `AppError` to its status/code and everything else to a masked 500.
- **Responses** — `sendSuccess` / `sendCreated`. Shape: `{ success, message, data?, meta? }`.
- **Async** — wrap controllers in `asyncHandler` (rejections flow to `errorHandler`).
- **Validation** — `validate(zodSchema)` middleware runs before the controller and replaces `req.body` with the parsed result.

---

## Auth & security model

- **Registration is decoupled from login.** `POST /api/auth/register` returns **202** with an identical message whether or not the email already exists (no enumeration) and issues **no tokens**. New email → verification email; existing email → "account already exists" email. The client logs in separately after verifying.
- **Login requires a verified email** — valid credentials for an unverified account return `403 EMAIL_NOT_VERIFIED` (checked after the password, so non-owners learn nothing).
- **JWT** — short-lived access + rotating refresh, each with a random `jti` so no two tokens collide. Refresh removes the presented token and adds a new one; tokens are capped at `MAX_REFRESH_TOKENS_PER_USER` per user (oldest evicted). Logout pulls one token; password reset clears all.
- **Refresh-token reuse detection** — a validly-signed refresh token that is no longer active (already rotated) is treated as theft: every session for that user is revoked.
- **Tokens at rest** — email-verification and password-reset tokens are stored as **SHA-256 hashes**; only the raw token is emailed. Verification tokens expire after 24h, reset tokens after 10 minutes.
- **Brute-force lockout** — `MAX_FAILED_LOGIN_ATTEMPTS` failures lock the account for `LOGIN_LOCK_WINDOW_MS`. A failed login for an unknown email is a silent no-op.
- **Password policy** — 8–128 chars including lower + upper + digit (`auth.schema.ts`).
- **Rate limiting** — global + auth limiters; both skip under `NODE_ENV=test`.
- **Email is non-fatal** — send failures are logged, never thrown.

### RBAC

`src/modules/rbac/roles.config.ts` is the single source of truth for roles (`user`, `admin`, `super_admin`) and their permissions. Guard routes with `requireRole(...)` or `requirePermission(...)`. Add a role by editing only that file.

---

## Module toggles

Features are enabled by env, not by deleting code. `src/app.ts` `require()`s and mounts each optional router only when its flag is true.

| Env var | Module |
|---|---|
| `MODULE_DOCS` | Swagger UI at `/docs` + raw OpenAPI at `/docs.json` |
| `MODULE_NOTIFICATIONS` | Firebase FCM + notification routes |
| `MODULE_STORAGE` | AWS S3 + storage routes |
| `MODULE_PAYMENTS` | Stripe + payment routes |
| `MODULE_ADMIN` | Admin routes |

**Stripe webhook** — `/api/payments/webhook` is registered with `express.raw({ type: 'application/json' })` **before** `express.json()`; the handler verifies the signature before processing.

---

## Environment & configuration

`src/config/env.ts` validates all env vars with Zod at startup and calls `process.exit(1)` on any problem. Copy `.env.example` to `.env` and fill it in. Key vars:

- `DATABASE_PROVIDER` = `memory` (default) | `postgresql`. `DATABASE_URL` is required only when `postgresql`.
- `CORS_ORIGINS` = comma-separated allowlist; empty falls back to `FRONTEND_URL`. No-`Origin` requests (curl, server-to-server) are allowed.
- `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET` (≥ 32 chars), expiries.
- SMTP, AWS S3, Firebase, Stripe — required only for their respective modules.
- `MODULE_*` toggles.

---

## Setup & run

### Quick start (no database)

```bash
nvm use                # Node 20 (see .nvmrc)
npm install
cp .env.example .env   # defaults to DATABASE_PROVIDER=memory
npm run dev
```

The app boots with the in-memory store — no Postgres.

### Full stack in Docker

`Dockerfile` is a two-stage build (Debian slim; build → lean prod runtime with only prod deps + the generated Prisma client, runs as non-root, with a `/health` HEALTHCHECK). `docker-compose.yml` brings up the whole stack — Postgres, a one-shot schema migration, then the app — in one command:

```bash
docker compose up --build -d   # postgres -> migrate (prisma db push) -> app
curl localhost:3000/health     # { status: 'ok', provider: 'postgresql', db: 'up' }
docker compose down            # stop (keeps data); add -v to wipe the volume
```

The `migrate` service is built from the `builder` stage (it carries the Prisma CLI the runtime image omits); `app` waits for it via `service_completed_successfully`, so the schema always exists before the app accepts traffic. Demo secrets are baked in for a standalone boot — override `JWT_*`, `SMTP_*`, etc. via a `.env` file or the shell; cloud modules are off by default.

### Just local Postgres (app on the host)

```bash
docker compose up -d postgres   # Postgres on localhost:5432 (user/password/myapp)
npm run prisma:generate && npm run prisma:push
DATABASE_PROVIDER=postgresql npm run dev
```

### Production (Prisma + PostgreSQL)

```bash
# .env: DATABASE_PROVIDER=postgresql, DATABASE_URL=postgresql://…
npm run prisma:generate
npm run prisma:migrate     # creates/updates tables (prisma migrate dev)
npm run build && npm start
```

---

## Testing & conformance

- `npm test` runs against the in-memory adapter — **zero infrastructure**. `tests/env.setup.ts` forces `DATABASE_PROVIDER=memory`; `tests/setup.ts` wipes the store between cases.
- **Conformance** is the safeguard that the in-memory adapter (which the tests use) stays behaviourally identical to Prisma (which production uses). `tests/conformance/userRepository.contract.ts` is one spec; `tests/user.repository.conformance.test.ts` runs it against `memory` always and against `prisma` when `DATABASE_URL` is set and `RUN_PRISMA_CONFORMANCE=true`:

  ```bash
  DATABASE_URL=postgresql://… npm run test:conformance
  ```

- CI (`.github/workflows/ci.yml`) spins a Postgres service, `prisma db push`es the schema, and runs the Prisma conformance pass. Extend the same harness to the payment/notification repositories as they grow.

---

## API reference

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/api/auth/register` | Public | Register — **202, no tokens, no enumeration** |
| POST | `/api/auth/login` | Public | Login (returns access + refresh) |
| POST | `/api/auth/refresh` | Public | Rotate tokens |
| POST | `/api/auth/logout` | Required | Logout current device |
| POST | `/api/auth/logout-all` | Required | Logout all devices |
| GET | `/api/auth/verify-email/:token` | Public | Verify email |
| POST | `/api/auth/forgot-password` | Public | Request reset (no enumeration) |
| POST | `/api/auth/reset-password` | Public | Reset password (clears sessions) |
| GET | `/api/users/me` | Required | Own profile |
| PATCH | `/api/users/me` | Required | Update profile |
| POST | `/api/users/me/avatar` | Required | Upload avatar |
| POST | `/api/users/me/fcm-token` | Required | Register push token |
| GET | `/api/admin/dashboard` | Admin | Stats |
| GET | `/api/admin/users` | Admin | List users |
| PATCH | `/api/admin/users/:id/role` | Admin | Change role |
| PATCH | `/api/admin/users/:id/toggle-active` | Admin | Activate/deactivate |
| POST | `/api/payments/create-intent` | Required | Create payment intent |
| POST | `/api/payments/webhook` | Stripe | Webhook (raw body) |
| GET | `/api/payments/history` | Required | Payment history |

---

## Health checks

`GET /health` is a readiness probe: it pings the active datastore (`SELECT 1` on Postgres; always up for the memory adapter) and returns `200 { status: 'ok', provider, db: 'up' }`, or `503 { status: 'degraded', db: 'down' }` when the database is unreachable. Point your load balancer / orchestrator at it. Logic lives in `src/shared/health.ts`.

## Graceful shutdown

`src/server.ts` traps `SIGTERM`/`SIGINT`, stops accepting new connections, and lets in-flight requests finish (`server.close`) before disconnecting Prisma. A 10s watchdog (`SHUTDOWN_TIMEOUT_MS`) force-exits if a request hangs, and repeated signals are ignored — so a stuck connection can't wedge a rolling deploy or container stop.

## API docs

`MODULE_DOCS` (default on) serves **Swagger UI at `/docs`** and the raw OpenAPI spec at **`/docs.json`**. The document (`src/docs/openapi.ts`) generates each request-body schema from the **same Zod validator** the route enforces via `z.toJSONSchema`, so the published contract can't drift from what the server actually accepts. Adding an endpoint means adding a path entry and reusing its Zod schema — there are no `@swagger` comment blocks to keep in sync. Set `MODULE_DOCS=false` to keep the spec private in production.

## Observability

Built so a production incident is debuggable, not a guessing game:

- **Request IDs** — `requestContext` (first middleware) stamps every request with an id (reusing an inbound `X-Request-Id` if present), returns it in the response header, and attaches `req.log` — a winston child logger pre-tagged with that id. Logging via `req.log` makes every line for a request correlate.
- **Structured access log** — `requestLogger` emits one JSON line per request (method, path, status, duration, userId) on completion; quiet in tests and for `/health`. JSON in production, pretty-printed in dev.
- **Request id in error bodies** — `AppError`s and 404s return `requestId`, so a user can quote it in a support ticket and you can find the exact request.
- **Error sink** — unexpected errors are logged with a stack and forwarded to a pluggable reporter (`src/shared/errors/errorReporter.ts`), a no-op until you wire one up:

  ```ts
  import { setErrorReporter } from './shared/errors/errorReporter';
  setErrorReporter((err, ctx) => Sentry.captureException(err, { extra: ctx }));
  ```

## Known limitations (intentionally open)

- The in-memory adapter is single-process and non-persistent — dev/test/demo only.
- **The rate limiters use an in-memory store** (`src/shared/middleware/rateLimiter.ts`), so they're accurate for a single instance only. Behind a proxy/LB, set the `TRUST_PROXY` env (a hop count like `1`, never a blanket `true` — that lets clients spoof `X-Forwarded-For` and bypass the limiter) or every client is keyed by the proxy IP; with >1 replica each process counts independently, making the effective limit ~N× the configured `max` (and restarts reset the window). When you scale out, swap in a shared store (`rate-limit-redis`) or rate-limit at the edge. The **per-account brute-force lockout is DB-backed** (Prisma) and stays correct across replicas — only the IP rate limiter is affected. Kept in-memory by default to preserve the zero-infra dev experience (no Redis to run `npm run dev`).
