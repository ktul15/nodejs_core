# Using this boilerplate for new projects

This is a production-oriented Express 5 + TypeScript backend scaffold. The best way to
reuse it is as a **GitHub template** — each new project starts from a clean history, not
a fork. This doc covers the full lifecycle: spin up → rebrand → configure → build → ship.

## 0. One-time: make the repo a template (maintainer)

```bash
gh api -X PATCH repos/ktul15/nodejs_core -f is_template=true
```

A template gives every new project clean history (no boilerplate commits trailing along),
unlike a fork. Done once on the canonical repo.

## 1. Spin up a new project

```bash
gh repo create my-app --template ktul15/nodejs_core --private --clone
cd my-app
nvm use            # Node 20 (see .nvmrc)
npm install
cp .env.example .env
npm run dev        # boots on the in-memory adapter — zero infra
```

A running, tested API in ~2 minutes: `/health` green, Swagger UI at `/docs`.

## 2. Rebrand (one command)

```bash
./scripts/rename.sh "My App" my-app
```

The script rewrites the scaffold identity:

- `package.json` `name` → the slug
- `docker-compose.yml` container/network names (`nodejs_core_*` → `my_app_*`)
- `.env` `APP_NAME` → the app name, and fresh `JWT_ACCESS_SECRET` / `JWT_REFRESH_SECRET`
  (generated with `openssl rand` if available)

Then review with `git diff`. Still do by hand: replace the project notes in `CLAUDE.md`
and update this `USAGE.md`/README for your app.

## 3. Configure for what you're building

- **Modules** — turn off what you don't use: `MODULE_PAYMENTS/STORAGE/NOTIFICATIONS=false`.
  Only fill the creds (Stripe / AWS / Firebase) for the ones you keep on. `MODULE_DOCS`,
  `MODULE_ADMIN` default on.
- **Persistence** — prototype on `memory`; when you need real data, set
  `DATABASE_PROVIDER=postgresql` and `docker compose up --build -d` (postgres → migrate → app).

## 4. Add your features (the one pattern to learn)

Every domain module copies the auth/user slice. For a new `order` module:

1. `order.entity.ts` — plain shape services see (never secrets)
2. `order.repository.ts` — the interface
3. `order.repository.memory.ts` **and** `order.repository.prisma.ts` — both adapters
4. `order.repository.provider.ts` — selects the adapter by `DATABASE_PROVIDER`
5. `order.service.ts` (depends on the provider, never a DB) → `order.controller.ts`
   (wrap handlers in `asyncHandler`, respond via `sendSuccess`/`sendCreated`) →
   `order.routes.ts` (guard with `validate(zodSchema)` + `requireRole(...)`)
6. Add the path to `src/docs/openapi.ts`, reusing the route's Zod schema
7. For payments-grade modules, extend the conformance harness
   (`tests/conformance/`) so the memory and Prisma adapters can't silently diverge

Rules: throw `AppError` subclasses (never raw `Error`); add a persisted field by changing
the entity, both adapters, and `prisma/schema.prisma` in lockstep. See `CLAUDE.md` for the
full contract.

## 5. Going to production

- `DATABASE_PROVIDER=postgresql`, real `DATABASE_URL`
- Real `JWT_*` secrets (the rename script generates these)
- `TRUST_PROXY=1` (or your real proxy hop count) when behind a proxy/LB — never a blanket
  `true` (it lets clients spoof `X-Forwarded-For` and bypass the rate limiter)
- `MODULE_DOCS=false` if you want the OpenAPI spec private
- Point the load balancer / readiness probe at `/health`
- `setErrorReporter((err, ctx) => Sentry.captureException(err, { extra: ctx }))` at startup
- The `Dockerfile` + `docker-compose.yml` already produce a working prod image

## 6. Pulling later boilerplate fixes

Template repos don't share history, so improvements made to the boilerplate later won't
auto-flow into projects already created. Two options:

- **Cherry-pick on demand** (simplest) — pull a specific fix when you actually need it.
- **Track upstream** — add the boilerplate as a git remote and merge selectively, only if
  you expect to follow it closely.

Don't set up syncing speculatively; cherry-pick is enough for most cases.

## Deferred-but-real items (close when relevant, not before)

- **Payments-adapter conformance tests** — the day you touch payments.
- **Lint/format (ESLint + Prettier) + a CI lint/audit gate**, and the current high-severity
  `npm audit` finding — whenever you do a hygiene pass.

These are genuine but per-project; build your feature first, harden the module you use.
