# ============================================================
# Forage (Folo API) — multi-stage: build bundle then run
# ============================================================

# --- Stage 1: build the esbuild bundle ---
FROM node:26-alpine AS builder

WORKDIR /build

# Copy only manifests + lockfile first (cacheable layer — busted only on dep changes)
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY patches/ ./patches/
COPY apps/forage/package.json ./apps/forage/
COPY packages/readability/package.json ./packages/readability/

# Install only forage and its transitive workspace deps (cached unless lockfile changes)
RUN npm install --global pnpm@10.17.0 && pnpm install --frozen-lockfile --ignore-scripts --filter forage...

# Copy source (busts build cache but not install cache)
COPY apps/forage/ ./apps/forage/
COPY packages/ ./packages/

RUN cd apps/forage && node esbuild.config.mjs

# --- Stage 2: minimal runtime image ---
FROM node:26-alpine AS runner

ARG APP_VERSION=0.10.0
LABEL org.opencontainers.image.version="${APP_VERSION}"

RUN apk add --no-cache dumb-init
ENV NODE_ENV=production
WORKDIR /app

RUN addgroup --system --gid 1001 forage-group && \
    adduser --system --uid 1001 forage

COPY --from=builder --chown=forage:forage-group /build/apps/forage/dist/forage.bundle.js ./forage.bundle.js
COPY --from=builder --chown=forage:forage-group /build/apps/forage/drizzle ./drizzle

USER forage
EXPOSE 3000

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "forage.bundle.js"]
