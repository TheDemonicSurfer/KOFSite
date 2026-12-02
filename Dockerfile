# syntax=docker/dockerfile:1
# ---------------------------------------------------------------------------
# The King of Fighters — production image (Next.js standalone output)
# Build:  docker build -t kof-website .
# Run:    docker run -p 3000:3000 -e DATABASE_URL=... kof-website
# ---------------------------------------------------------------------------
# Requires next.config.ts to contain `output: "standalone"` (see next.config.ts).
# Requires a non-empty ./public directory (public/robots.txt, public/favicon.svg).
#
# LOCKFILE NOTE
# -------------
# The deps stage copies `package-lock.json*` (a GLOB, not a literal filename).
# Docker COPY only fails when *no* source matches, so:
#   - package.json            -> always required (fatal if missing)
#   - package-lock.json       -> OPTIONAL (a zero-match glob is not an error)
# The install command is chosen at build time:
#   - lockfile present        -> `npm ci` (reproducible); if it fails because the
#                                lockfile has drifted from package.json, retry
#                                with `npm install` instead of failing the build
#   - lockfile absent         -> `npm install` directly
# This is what makes `docker build` and `docker compose up --build` succeed from
# a checkout that does not contain the lockfile, instead of erroring with:
#   failed to compute cache key: "/package-lock.json" not found: not found
# ---------------------------------------------------------------------------

# ---- Stage 1: deps ---------------------------------------------------------
FROM node:20-alpine AS deps
WORKDIR /app
# `package-lock.json*` glob: never a hard failure when the lockfile is absent.
COPY package.json package-lock.json* ./
RUN if [ -f package-lock.json ]; then \
      echo ">> package-lock.json found -> npm ci"; \
      (npm ci --include=dev --no-audit --no-fund \
        || (echo ">> lockfile out of sync -> falling back to npm install" \
            && npm install --include=dev --no-audit --no-fund)); \
    else \
      echo ">> package-lock.json NOT in build context -> npm install"; \
      npm install --include=dev --no-audit --no-fund; \
    fi \
    && npm cache clean --force

# ---- Stage 2: builder ------------------------------------------------------
FROM node:20-alpine AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# DATABASE_URL is not needed at build time (all DB calls are runtime/dynamic),
# but we set a placeholder so nothing throws during static analysis.
ENV DATABASE_URL=postgresql://postgres:postgres@localhost:5432/kof_db
RUN npm run build

# ---- Stage 3: runner -------------------------------------------------------
FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

RUN addgroup -g 1001 -S nodejs && adduser -u 1001 -S nextjs -G nodejs

# static assets (./public must exist in the repo or this step fails)
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
# self-contained server emitted by `output: "standalone"`
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=25s --retries=5 \
  CMD wget -q --spider --tries=1 http://127.0.0.1:3000/api/health || exit 1

CMD ["node", "server.js"]
