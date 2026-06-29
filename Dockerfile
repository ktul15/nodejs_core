# syntax=docker/dockerfile:1

# Debian slim (glibc) rather than Alpine: Prisma's query engine ships a matching
# native binary and just needs openssl, avoiding the musl/libssl.so.1.1 mismatch.

# ---- Build stage: full deps, generate Prisma client, compile TypeScript ----
FROM node:20-slim AS builder
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm ci

COPY prisma ./prisma
RUN npx prisma generate

COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# ---- Runtime stage: prod deps only + compiled output ----
FROM node:20-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm ci --omit=dev

# Prisma CLI is a devDependency, so the prod install above does NOT generate the
# client — copy the generated client (built on the same base image) from builder.
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/dist ./dist
COPY prisma ./prisma

# Winston writes to ./logs; create it writable and drop root.
RUN mkdir -p logs && chown -R node:node /app
USER node

EXPOSE 3000

# Liveness probe hitting the app's own /health (Node 20 has global fetch — no extra pkg).
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "dist/server.js"]
