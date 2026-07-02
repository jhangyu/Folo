# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project overview

Folo is an RSS/feed reader ("follow everything in one place") shipped as desktop (Electron), mobile (React Native/Expo), and web apps, backed by a Hono API server. It's a pnpm + Turborepo monorepo.

- `apps/desktop` – Electron app. `layer/renderer` (Vite + React SPA) is the **primary web app** and also runs standalone in browsers; `layer/main` is the Electron main process.
- `apps/mobile` – React Native app via Expo, with native modules in `native/` and an in-app web view renderer in `web-app/`.
- `apps/ssr` – minimal SSR service used for external link/content sharing previews.
- `apps/forage` – Hono API server (Drizzle ORM + Postgres, pg-boss job queue, Redis).
- `apps/landing` – marketing site (Next.js).
- `apps/ota` – OTA update service (Cloudflare Worker).
- `apps/cli` – CLI tool.
- `packages/internal` – shared code across desktop/mobile/SSR: `atoms` (Jotai), `store` (Zustand), `database` (Drizzle + SQLite), `components`, `hooks`, `models`, `shared`, `utils`, `tracker`, `logger`.
- `packages/readability` – content-extraction package (patched `@mozilla/readability`).
- `packages/configs` – shared tsconfig/tailwind config.

Each app/package that has notable conventions carries its own `AGENTS.md` (root `AGENTS.md`, `apps/desktop/AGENTS.md`, `apps/mobile/AGENTS.md`, `packages/internal/AGENTS.md`). **Read the closest one to the file you're editing** — it documents UIKit color tokens, icon usage (MingCute `i-mgc-*`), Framer Motion conventions, and component-placement rules in detail; this file only covers commands and big-picture architecture.

## Commands

Install (also builds `packages/*` via `postinstall`):

```bash
pnpm install
```

Dev servers:

```bash
cd apps/desktop && pnpm run dev:web       # desktop renderer in browser (fastest iteration)
cd apps/desktop && pnpm run dev:electron  # full Electron
cd apps/mobile && pnpm run dev            # Expo; or `pnpm run ios` / `pnpm run android`
cd apps/ssr && pnpm run dev
cd apps/forage && pnpm run dev
```

Quality gates — run in this order (typecheck → lint → test):

```bash
pnpm run typecheck   # turbo typecheck (depends on @follow/electron-main#build)
pnpm run lint         # tsslint + eslint
pnpm run lint:fix
pnpm run test         # CI=1 pnpm --recursive run test
```

Or use the unified build script (`scripts/build.sh`), which wraps the same commands and adds Docker targets:

```bash
bash scripts/build.sh typecheck|lint|test|packages|folo|forage|docker|all
```

Building:

```bash
pnpm run build:web           # desktop renderer as static web assets -> apps/desktop/out/web
pnpm run build:packages       # build packages/** only
cd apps/desktop && pnpm run build:electron  # packaged Electron app
```

**Tests are per-package**, not a single root workspace — `vitest.workspace.ts`/`.js` at the root are explicitly non-functional (see file comments). Run tests inside the relevant app/package, or use `pnpm --filter <name> test` from root. To run a single test file:

```bash
cd apps/forage && pnpm exec vitest run path/to/file.test.ts
```

E2E (desktop, Playwright): `cd apps/desktop && pnpm run e2e:web` / `e2e:electron`.
E2E (mobile, Maestro): `cd apps/mobile && pnpm run e2e:ios` / `e2e:android`.

A pre-commit hook (simple-git-hooks + lint-staged) runs `eslint --fix` and `prettier` on staged files automatically.

## Architecture

### Desktop renderer (primary web app)

`apps/desktop/layer/renderer/src` is a Vite + React 19 SPA that runs both inside Electron and as a standalone browser app (toggled by the `WEB_BUILD` env var). Routes are file-based: files under `src/pages/**/*.tsx` are compiled by a Vite plugin into `src/generated-routes.ts` (auto-generated, do not hand-edit). Feature code lives under `src/modules/<feature>` (e.g. `entry-column`, `feed`, `ai-chat`, `subscription-column`, `panel`); shared/generic UI belongs in `packages/internal/components` instead.

### Electron main process

`apps/desktop/layer/main/src` handles system integration — `ipc/` for main↔renderer IPC handlers, `modules/`, `manager/`, `updater/` for app updates. The renderer talks to it only through the IPC/preload bridge, never directly.

### State & data

- Jotai (`packages/internal/atoms`) for atomic UI state, shared across desktop/mobile.
- Zustand (`packages/internal/store`) for larger app stores.
- TanStack Query for server state / data fetching.
- Drizzle ORM + SQLite (`packages/internal/database`) for local persistence, with platform-specific driver implementations and versioned SQL migrations.

### Backend (Forage)

`apps/forage` is a Hono server using Drizzle + Postgres for storage, `pg-boss` for background jobs, and Redis for caching/queues. `better-auth` handles authentication.

### Mobile

`apps/mobile` is Expo/React Native, sharing state and business logic with desktop via `packages/internal`. Native platform code lives in `native/`; HTML content is rendered through an embedded web view in `web-app/`. Mobile uses NativewindCSS directly (not `packages/internal/components`, which targets web UIKit-color styling) and its own icon set in `apps/mobile/src/icons` (or check `AGENTS.md` for the current path).

### i18n

i18next with flat (non-nested) translation keys, no `defaultValue` fallback. New user-facing strings need entries in `locales/` for `en`, `zh-CN`, and `ja` at minimum.
