# ============================================================
# Folo (Web Frontend) — reproducible bundle + runtime deps
# ============================================================
FROM node:26-alpine AS builder

ENV NODE_ENV=production
WORKDIR /app

RUN apk add --no-cache git
RUN npm install --global pnpm@10.17.0

# Phase 1: package manifests only (cacheable install layer)
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc turbo.json ./
COPY patches ./patches
COPY apps/ssr/package.json ./apps/ssr/
COPY apps/desktop/package.json ./apps/desktop/
COPY apps/desktop/layer/main/package.json ./apps/desktop/layer/main/
COPY apps/desktop/layer/renderer/package.json ./apps/desktop/layer/renderer/
COPY packages/readability/package.json ./packages/readability/
COPY packages/configs/package.json ./packages/configs/
COPY packages/internal/atoms/package.json ./packages/internal/atoms/
COPY packages/internal/components/package.json ./packages/internal/components/
COPY packages/internal/constants/package.json ./packages/internal/constants/
COPY packages/internal/database/package.json ./packages/internal/database/
COPY packages/internal/hooks/package.json ./packages/internal/hooks/
COPY packages/internal/logger/package.json ./packages/internal/logger/
COPY packages/internal/models/package.json ./packages/internal/models/
COPY packages/internal/shared/package.json ./packages/internal/shared/
COPY packages/internal/store/package.json ./packages/internal/store/
COPY packages/internal/tracker/package.json ./packages/internal/tracker/
COPY packages/internal/types/package.json ./packages/internal/types/
COPY packages/internal/utils/package.json ./packages/internal/utils/

# ponytail: narrow workspace to only folo-build-relevant packages, drop react-native patches
RUN printf 'packages:\n  - apps/ssr\n  - apps/desktop\n  - apps/desktop/layer/*\n  - packages/**/*\n  - "!**/example"\n  - "!**/example/**"\n\n' > /tmp/pkgs.yaml && \
    sed -i '/^packages:/,/^$/d' pnpm-workspace.yaml && \
    cat /tmp/pkgs.yaml pnpm-workspace.yaml > /tmp/ws.yaml && \
    mv /tmp/ws.yaml pnpm-workspace.yaml && \
    sed -i '/react-native-sheet-transitions/d; /react-native-track-player/d' pnpm-workspace.yaml

RUN pnpm install --no-frozen-lockfile --ignore-scripts --prod=false --force

# Phase 2: source files (only busts build cache, not install)
COPY tsconfig.json tsslint.config.ts ./
COPY locales ./locales
COPY icons ./icons
COPY scripts ./scripts
COPY apps/desktop ./apps/desktop
COPY apps/ssr ./apps/ssr
COPY packages ./packages

# Phase 3: build
RUN pnpm --filter @follow-app/readability build
RUN pnpm --filter @follow/ssr build
RUN pnpm --filter Folo build:web
RUN test -s apps/ssr/dist/server/index.mjs && \
    test -d apps/ssr/dist/dist-external && \
    find apps/ssr/dist/dist-external -name '*.js' -type f | grep -q .

# Phase 4: esbuild bundle — collapse runtime npm deps into a single file.
# After this step dist/server/index.bundled.mjs is self-contained except for
# @resvg/resvg-js (native .node) and satori (WASM) which stay external.
COPY docker/ssr-esbuild-server.mjs ./docker/ssr-esbuild-server.mjs
RUN node docker/ssr-esbuild-server.mjs

FROM node:26-alpine AS runner

ARG APP_VERSION=0.10.0
LABEL org.opencontainers.image.version="${APP_VERSION}"

RUN apk add --no-cache dumb-init
ENV NODE_ENV=production
WORKDIR /app

RUN addgroup --system --gid 1001 folo-group && \
    adduser --system --uid 1001 folo

# Only install packages that cannot be bundled (native bindings / WASM).
# Everything else is already inlined in dist/server/index.bundled.mjs.
RUN npm install --save \
    @resvg/resvg-js@2.6.2 \
    satori@0.19.2 \
    @fontsource/sn-pro@5.2.6 \
    kose-font@1.0.0

COPY --from=builder --chown=folo:folo-group /app/apps/ssr/dist/ ./dist/
COPY --from=builder --chown=folo:folo-group /app/apps/desktop/out/web/ ./dist/dist-external/web/

# CRITICAL: Remove dist/index.html so sirv doesn't intercept GET /
# The global route handler must serve it with env injection
RUN rm dist/index.html

USER folo
EXPOSE 2234

ENTRYPOINT ["dumb-init", "--"]
CMD ["node", "dist/server/index.bundled.mjs"]
