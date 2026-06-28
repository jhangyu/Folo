---
project: Folo
description: "RSS Reader with AI features — Electron desktop, mobile, SSR web, self-hosted backend, OTA service, CLI"
updated: 2026-06-28
---

# File Index — Folo Project Map

> **Single Source of Truth** for the entire project's file/directory map.
> Per `rule.md`, AI agents MUST consult this file first before any global search.

## Quick Lookup

| Task                            | Path                                                                                                     |
| ------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Server API entry & route mounts | `apps/forage/src/index.ts`                                                                               |
| Add a new server route          | `apps/forage/src/routes/<name>.ts` + register in `src/index.ts` + re-export in `routes/index.ts`         |
| Server DB schema (new table)    | `apps/forage/src/db/schema/<name>.ts` + add to `index.ts` + `relations.ts`                               |
| Server DB migrations            | `apps/forage/drizzle/` (generated) + `drizzle.config.ts`                                                 |
| Server tests (Vitest)           | `apps/forage/tests/*.test.ts` + `tests/specs/*.spec.ts` + `tests/setup.ts`                               |
| Server env vars (Zod)           | `apps/forage/src/env.ts` + `.env.example`                                                                |
| Auth config (better-auth)       | `apps/forage/src/auth/config.ts`                                                                         |
| Redis cache helper              | `apps/forage/src/cache/index.ts`                                                                         |
| pg-boss job queue               | `apps/forage/src/lib/boss.ts`                                                                            |
| Desktop main process entry      | `apps/desktop/layer/main/src/index.ts` + `bootstrap.ts`                                                  |
| Desktop renderer entry          | `apps/desktop/layer/renderer/src/` (React + Vite)                                                        |
| Desktop IPC services            | `apps/desktop/layer/main/src/ipc/services/*.ts`                                                          |
| Desktop feature modules         | `apps/desktop/layer/renderer/src/modules/<name>/`                                                        |
| Desktop settings tabs           | `apps/desktop/layer/renderer/src/modules/settings/tabs/`                                                 |
| Shared UI components            | `packages/internal/components/src/ui/<name>/`                                                            |
| Shared store (jotai)            | `packages/internal/store/src/modules/<name>/`                                                            |
| Shared DB services (RN/desktop) | `packages/internal/database/src/services/`                                                               |
| Mobile screens                  | `apps/mobile/src/screens/(stack)\|(modal)\|(headless)/`                                                  |
| Mobile feature modules          | `apps/mobile/src/modules/<name>/`                                                                        |
| SSR router / OG images          | `apps/ssr/src/router/` + `src/lib/og/`                                                                   |
| Landing pages                   | `apps/landing/src/app/[locale]/`                                                                         |
| CLI commands                    | `apps/cli/src/commands/`                                                                                 |
| OTA routes                      | `apps/ota/src/routes/`                                                                                   |
| Server dev/test scripts         | `scripts/forage/`                                                                                        |
| Docker stacks                   | `docker-compose.yml` (prod) + `docker-compose-dev.yml` (dev) ✅ NEW                                      |
| Build scripts                   | `scripts/build.sh` ✅ NEW                                                                                |
| Maintenance docs                | `rule.md`, `task.md`, `memory.md`, `plan.md`, `handover.md`, `unit_test.md`, `maintenance_docs_guide.md` |
| Build scripts                   | `scripts/build.sh`                                                                                       |
| Task logs                       | `docs/logs/YYYY-MM-DD/`                                                                                  |
| Web-extraction plans            | `docs/web-extraction/`                                                                                   |

---

## Root Configuration

- `package.json` — `@follow/monorepo`, pnpm 10.17.0, turbo scripts (`build:packages`, `dev:web`, `test`, `lint`, `typecheck`)
- `pnpm-workspace.yaml` — workspace globs (`apps/*`, `packages/**/*`, `apps/desktop/layer/*`, `apps/mobile/web-app`), catalog, overrides, patchedDependencies
- `pnpm-lock.yaml` — lockfile (generated)
- `.npmrc` — `shamefully-hoist=true`, `node-linker=hoisted`, `save-exact=true`
- `.nvmrc` — Node version pin
- `turbo.json` — turbo pipeline config
- `tsconfig.json` — root TS config
- `tsslint.config.ts` — TSSLint config
- `eslint.config.mjs` — ESLint flat config
- `.prettierrc.mjs` / `.prettierignore` — Prettier config
- `.editorconfig` — editor formatting rules
- `vitest.workspace.ts` / `vitest.workspace.js` — Vitest workspace config
- `vercel.json` — Vercel deployment config
- `buildServer.json` — server build config
- `conductor.json` — Conductor orchestration config
- `changelogithub.config.ts` — changelog generation config
- `docker-compose.yml` — production stack (postgres, redis, server, web)
- `docker-compose-dev.yml` — dev infrastructure compose (postgres, redis, web)
- `.dockerignore` — Docker build ignore rules
- `rule.md` — Development S.O.P. (mandatory workflow)
- `AGENTS.md` — agent guidance
- `README.md` — project README
- `CONTRIBUTING.md` — contribution guide
- `CODE_OF_CONDUCT.md` — code of conduct
- `SECURITY.md` — security policy
- `LICENSE` — AGPL-3.0-only
- `serialize-error-13.0.1.tgz` — vendored patched dependency tarball (NOT committed, in .gitignore)
- `maintenance_docs_guide.md` — bootstrap guide for new maintenance docs setup
- `handover.md`, `plan.md`, `task.md` — maintenance docs (per `rule.md`)

---

## apps/desktop — Electron Desktop App (`Folo`)

### Root (`apps/desktop/`)

- `package.json` — `Folo`, Electron Forge app, `main: ./dist/main/index.js`
- `electron.vite.config.ts` — Electron-Vite unified config
- `forge.config.cts` — Electron Forge makers config
- `vite.config.ts` / `vite.config.electron-render.ts` — Vite configs
- `configs/vite.render.config.ts`, `configs/vite.electron-render.config.ts` — split Vite configs
- `tailwind.config.ts` / `postcss.config.cjs` — styling
- `bump.config.ts`, `bump.hotfix.config.js` — version bump configs
- `release.json`, `release-plan.json` — release metadata (generated)
- `wrangler.jsonc` — Cloudflare deployment config
- `.env.example` — env template
- `dev-only/dev-app-update.yml` — dev auto-update config
- `changelog/` — per-version changelog files (generated)
- `static/appx/` — Windows APPX assets
- `resources/` — icons (`icon.icns`, `icon.ico`, `icon.png`, tray icons, `app-update.yml`)
- `scripts/` — `apply-changelog.ts`, `apply-release-config.ts`, `generate-appx-manifest.ts`, `merge-yml.ts`, `update-windows-yml.ts` (+ tests)
- `plugins/vite/` — Vite plugins: `ast.ts`, `cleanup.ts`, `compress.ts`, `deps.ts`, `generate-main-hash.ts`, `hmr.ts`, `html-inject.ts`, `i18n-hmr.ts`, `locales-json.ts`, `locales.ts`
- `e2e/` — Playwright E2E (`playwright.config.ts`, `tests/electron/core.spec.ts`, `tests/web/core.spec.ts`, `tests/web/settings-sync.spec.ts`, `support/` helpers, `scripts/capture-ui-audit.ts`)
- `out/` — build output (generated artifact, not committed)
- `node_modules/` — (not committed)

### `apps/desktop/layer/main/` — Electron Main Process (`@follow/electron-main`)

- `package.json` — main process package
- `preload/index.ts` (+ `index.d.ts`) — preload bridge exposing IPC to renderer
- `src/index.ts` — Electron app entry
- `src/bootstrap.ts` / `src/before-bootstrap.ts` — bootstrap sequence
- `src/env.ts` — main env
- `src/helper.ts` — main helpers
- `src/constants/app.ts`, `src/constants/system.ts` — main constants
- `src/manager/` — `app.ts`, `bootstrap.ts`, `lifecycle.ts`, `window.ts` (window/lifecycle managers)
- `src/ipc/index.ts` — IPC registry
- `src/ipc/services/` — 11 IPC services: `app.ts`, `auth.ts`, `cli.ts`, `debug.ts`, `dock.ts`, `image-referer.ts`, `integration.ts`, `menu.ts`, `obsidian-frontmatter.ts`, `reader.ts`, `setting.ts` (test files excluded)
- `src/lib/` — `api-client.ts`, `auth-cookies.ts` (+test), `auth-cookie-migration.ts`, `cleaner.ts`, `cli-login-token.ts`, `cli-session-sync.ts` (+test), `dock.ts`, `download.ts`, `i18n.ts`, `image-referer-registry.ts`, `proxy.ts` (+test), `router.ts`, `store.ts`, `tray.ts` (+test), `user.ts`, `utils.ts`
- `src/updater/` — auto-updater: `api.ts` (+test), `configs.ts`, `follow-update-provider.ts`, `hot-updater.ts` (+test), `index.ts` (+test), `logger.ts`, `types.ts`, `windows-updater.ts`
- `src/modules/language-detection/index.ts` — language detection module
- `src/shims/utf-8-validate.cjs` — native module shim
- `src/@types/` — type defs

### `apps/desktop/layer/renderer/` — React Renderer (`@follow/web`)

- `package.json` — renderer package
- `public/` — static assets
- `src/main.tsx` (entry) → React app
- `src/atoms/settings/` — jotai settings atoms
- `src/assets/` — renderer assets
- `src/styles/` — global styles
- `src/@types/` — type defs

#### `src/lib/` — renderer utilities

- `api-client.ts`, `client.ts`, `client-session.ts`, `auth.ts`, `app.ts`, `avatar-upload.ts`, `clipboard.ts`, `defineQuery.ts`, `dev.tsx`, `error-parser.ts`, `export.ts`, `features.tsx`, `font-family.ts`, `ga4.ts`, `img-proxy.ts`, `issues.ts`, `jotai.ts`, `language.ts`, `load-language.ts`, `log.ts`, `mas-review.ts`, `native-menu.ts`, `native-menu.web.ts`, `observe-resize.ts`, `parse-html.ts`, `parse-markdown.ts`, `parsers.ts`, `platform-service.ts`, `query-client.ts`, `simple-text-selection.ts` (+ more)
- `__tests__/` — `export.test.ts`, `font-family.test.ts`, `mas-review.test.ts`, `parse-html.test.ts`

#### `src/hooks/`

- `biz/` — business hooks: `useEntryActions.tsx`, `useEntryContextMenu.ts`, `useFeedActions.tsx`, `useFollow.tsx`, `useRegisterImageReferer.ts`, `useSubscriptionActions.tsx`, `useNavigateEntry.ts`, `useAsRead.ts`, `useContextMenuActionShortCutTrigger.ts`, `useDiscoverRSSHubRoute.tsx`, `useFeature.ts`, `usePeekModal.tsx`, `useProxySetting.ts`, `useReduceMotion.ts`, `useRenderStyle.tsx`, `useRouteParams.ts`, `useShowEntryDetailsColumn.ts`, `useTimelineList.ts`, `useTraySetting.ts`
- `common/` — `useBizQuery.ts`, `useContextMenu.tsx`, `useFeedSafeUrl.ts`, `useI18n.ts`, `useLoginModal.tsx`, `usePreventOverscrollBounce.ts`, `useRecaptchaToken.ts`, `useRequireLogin.ts`, `useSyncTheme.ts`, `index.ts`

#### `src/providers/` — React context providers

- `root-providers.tsx`, `user-provider.tsx`, `i18n-provider.tsx`, `setting-sync.tsx`, `server-configs-provider.tsx`, `context-menu-provider.tsx` (+test), `extension-expose-provider.tsx`, `external-jump-in-provider.tsx`, `global-focusable-provider.tsx`, `global-hotkeys-provider.tsx`, `hotkey-provider.tsx`, `main-view-hotkeys-provider.tsx`, `inject-styles-provider.tsx`, `invalidate-query-provider.tsx`, `popover-provider.tsx`, `wrapped-element-provider.tsx`, `app-grid-layout-container-provider.tsx`
- `lazy/index.ts`, `lazy/index.electron.ts` — lazy-loaded providers

#### `src/queries/` — TanStack Query definitions

- `auth.ts`, `discover.ts`, `entries.ts`, `feed.ts`, `index.ts`, `mcp.ts`, `messaging.ts`, `ota-versions.ts`, `rsshub.ts`, `server-configs.ts`, `settings.ts`, `users.ts`, `wallet.tsx`, `_.ts`, `types.d.ts`

#### `src/store/` — local renderer store

- `feed/hooks.ts`, `image/db.ts`, `image/index.ts`, `search/*` (`constants.ts`, `helper.ts`, `index.ts`, `types.ts`), `utils/clear.ts`, `utils/helper.ts` (+test)

#### `src/initialize/` — app init

- `index.ts`, `helper.ts`, `history.ts`, `queue.ts`, `settings.ts`, `analytics.ts`, `global-shortcuts.ts`
- `migrates/` — `index.ts`, `helper.ts`, `v/v1.ts`

#### `src/workers/sw/` — service worker

- `index.ts`, `pusher.ts`

#### `src/components/` — renderer components

- `common/`, `errors/`, `mobile/`, `ux/`
- `ui/` — feature UI: `ai-summary-card/`, `auto-completion/`, `background/`, `button/`, `code-highlighter/`, `crop/`, `datetime/`, `dropdown-menu/`, `fab/`, `hover-preview/`, `keyboard-recorder/`, `markdown/`, `media/`, `modal/`, `paper/`, `peek-modal/` (+ more)

#### `src/pages/` — file-based routes

- `(main)/layout.tsx`, `(main)/index.sync.tsx`
- `(main)/(layer)/timeline/[timelineId]/layout.tsx`, `…/[feedId]/layout.tsx`, `…/[feedId]/index.tsx`, `…/[feedId]/[entryId]/index.tsx`
- `(main)/(layer)/(ai)/ai/index.tsx`
- `(main)/(layer)/(subview)/layout.tsx`, `action/index.tsx`, `discover/index.tsx`, `discover/category/[category].tsx`, `power/index.tsx`, `rsshub/index.tsx`
- `settings/index.tsx`, `settings/layout.tsx`, `settings/(settings)/*` — `about.tsx`, `ai.tsx`, `appearance.tsx`, `cli.tsx`, `data-control.tsx`, `feeds.tsx`, `general.tsx`, `integration.tsx`, `list.tsx`, `notifications.tsx`, `plan.tsx`, `profile.tsx`, `shortcuts.tsx`, `spotlight.tsx`

#### `src/modules/` — feature modules (42 modules)

| Module                 | Files | Description                                                                                                                                                                                                                                                                                        |
| ---------------------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ai-chat/`             | 180   | AI chat — `atoms/`, `components/` (`3d-models/`, `context-bar/`, `displays/`, `file/`, `layouts/`, `message/`, `shared/`, `ui/`, `welcome/`), `constants/`, `editor/`, `hooks/`, `services/`, `store/`, `types/`, `utils/`                                                                         |
| `settings/`            | 80    | Settings hub — `tabs/` (about, ai, appearance, cli, data-control, feeds, general, integration, lists, notifications, plan, shortcut, spotlight), `helper/`, `hooks/`, `icons/`, `modal/`, `sections/`, `context.tsx`, `control.tsx`, `section.tsx`, `settings-glob.ts`, `utils.ts`, `constants.ts` |
| `entry-content/`       | 65    | Entry reading view — `actions/`, `components/`, `constants/`, `hooks/`                                                                                                                                                                                                                             |
| `entry-column/`        | 65    | Entry list column — `atoms/`, `components/`, `context/`, `hooks/`, `Items/`, `layouts/`, `store/`, `templates/`                                                                                                                                                                                    |
| `command/`             | 27    | Command palette — `commands/`, `hooks/`, `registry/`, `shortcuts/`                                                                                                                                                                                                                                 |
| `discover/`            | 27    | Discover feeds — `atoms/`, `Inbox/`                                                                                                                                                                                                                                                                |
| `subscription-column/` | 27    | Subscription list — `sort-by/`, `subscription-list/`                                                                                                                                                                                                                                               |
| `profile/`             | 11    | User profile                                                                                                                                                                                                                                                                                       |
| `ai-task/`             | 10    | AI task orchestration                                                                                                                                                                                                                                                                              |
| `action/`              | 9     | Action rules (webhooks)                                                                                                                                                                                                                                                                            |
| `app-tip/`             | 9     | App tips/onboarding hints                                                                                                                                                                                                                                                                          |
| `integration/`         | 9     | Third-party integrations                                                                                                                                                                                                                                                                           |
| `power/`               | 8     | Power mode                                                                                                                                                                                                                                                                                         |
| `renderer/`            | 7     | Custom renderer config                                                                                                                                                                                                                                                                             |
| `user/`                | 6     | User module                                                                                                                                                                                                                                                                                        |
| `ai-onboarding/`       | 5     | AI onboarding flow                                                                                                                                                                                                                                                                                 |
| `feed/`                | 5     | Feed UI (icon, title, summary, certification)                                                                                                                                                                                                                                                      |
| `new-user-guide/`      | 5     | New user guide                                                                                                                                                                                                                                                                                     |
| `review-prompt/`       | 5     | Review prompt                                                                                                                                                                                                                                                                                      |
| `app-layout/`          | 15    | Layouts — `ai/` (AIChatFixedPanel, AIChatFloatingPanel, AISplineButton), `ai-enhanced-timeline/`, `entry-content/`, `MainDestopLayout.tsx`, `LAYOUT_ARCHITECTURE.md`                                                                                                                               |
| `auth/`                | 3     | Auth UI                                                                                                                                                                                                                                                                                            |
| `claim/`               | 3     | Feed claim                                                                                                                                                                                                                                                                                         |
| `modal/`               | 4     | Modal infra                                                                                                                                                                                                                                                                                        |
| `customize-toolbar/`   | 4     | Toolbar customization                                                                                                                                                                                                                                                                              |
| `player/`              | 4     | Media player                                                                                                                                                                                                                                                                                       |
| `upgrade/`             | 4     | Upgrade flow                                                                                                                                                                                                                                                                                       |
| `panel/`               | 3     | Panel — `cmdf.tsx`, `cmdk.tsx` (+css), `cmdn.tsx`                                                                                                                                                                                                                                                  |
| `rsshub/`              | 3     | RSSHub UI                                                                                                                                                                                                                                                                                          |
| `app/`                 | 2     | App shell                                                                                                                                                                                                                                                                                          |
| `plan/`                | 2     | Plan/subscription                                                                                                                                                                                                                                                                                  |
| `ai-chat-session/`     | 4     | AI chat session                                                                                                                                                                                                                                                                                    |
| `debug/`               | 1     | Debug tools                                                                                                                                                                                                                                                                                        |
| `download/`            | 1     | Download                                                                                                                                                                                                                                                                                           |
| `editor/`              | 1     | Editor                                                                                                                                                                                                                                                                                             |
| `shared/`              | 1     | Shared module bits                                                                                                                                                                                                                                                                                 |
| `spotlight/`           | 1     | Spotlight search                                                                                                                                                                                                                                                                                   |
| `trending/`            | 1     | Trending                                                                                                                                                                                                                                                                                           |
| `update-notice/`       | 1     | Update notice                                                                                                                                                                                                                                                                                      |
| `wallet/`              | 1     | Wallet                                                                                                                                                                                                                                                                                             |

---

## apps/forage — Hono API Server Application (`forage`)

> Staged, NOT yet committed. Hono + better-auth + Drizzle (PostgreSQL) + Redis + pg-boss. ~72 endpoints across 16 route files (including barrel).
> Entry: `src/index.ts`. All routes mounted under `/*` (auth under `/better-auth/*`).

### Root configs

- `package.json` — `forage`; scripts: `dev` (tsx watch), `build` (tsc), `start`, `db:generate`, `db:migrate`, `test` (vitest), `build:bundle` (esbuild)
- `drizzle.config.ts` — Drizzle Kit config
- `esbuild.config.mjs` — production bundler
- `vitest.config.ts` — Vitest config (node env, `setupFiles: tests/setup.ts`, JSON reporter → `tests/results.json`)
- `tsconfig.json` — TS config
- `Dockerfile` — multi-stage build (`node:26-alpine` → `server.bundle.js`)
- `.env`, `.env.example`, `.env.test` — env files
- `server.log` — runtime log (generated)

### `src/`

- `index.ts` — Hono app, global middleware (cors, logger, rate limiter, auth), static `/uploads/*`, route mounts, `/health`, `startBoss()`, `serve()`
- `env.ts` — Zod-validated env (`DATABASE_URL`, `REDIS_URL`, `BETTER_AUTH_URL`, `AUTH_SECRET`, `CORS_ORIGIN`, `TRUSTED_PROXY_IPS`, `REQUIRE_EMAIL_VERIFICATION`, etc.)
- `auth/index.ts` — better-auth instance export
- `auth/config.ts` — better-auth config (email, social, magic-link, 2FA, sessions)
- `auth/plugins/custom-get-providers.ts` — custom Better Auth `/get-providers` plugin (SSR login auth provider support) ✅ Created (2026-06-28) — custom GetProviders plugin created at apps/forage/src/auth/plugins/custom-get-providers.ts, now enabled at auth/index.ts:132
- `middleware/index.ts` — barrel for `authMiddleware`, `corsMiddleware`, `errorHandler`, `notFoundHandler`
- `middleware/auth.ts` — session auth middleware (`requireAuth`)
- `middleware/cors.ts` — CORS middleware
- `middleware/error-handler.ts` — error + 404 handlers
- `cache/index.ts` — Redis client (`getRedis()`, lazy connect)
- `lib/boss.ts` — pg-boss singleton + `startBoss()`
- `lib/cursor.ts` — cursor pagination helper
- `lib/rss-parser.ts` — RSS parser for Feed Discovery
- `db/index.ts` — Drizzle `db` export (pg pool)

### `src/routes/` — 16 route files including barrel (mounted in `index.ts`)

| File               | Mount            | Endpoints                                                                                                                                                                                                                                                                                                                |
| ------------------ | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `index.ts`         | —                | Barrel re-exporting all route modules                                                                                                                                                                                                                                                                                    |
| `auth.ts`          | `/better-auth`   | `app.all("/*")` → better-auth handler (sign-in/up/email/social/magic-link, sign-out, get-session, update-user, change-email/password, forget/reset-password, send-verification-email, link/unlink social, list-accounts, get-providers, delete-user-custom, one-time-token/apply, two-factor enable/disable/verify-totp) |
| `feeds.ts`         | `/feeds`         | `GET /`, `GET /analytics`, `POST /refresh`, `POST /reset`, `GET /claim/message`, `POST /claim/challenge`, `GET /claim/list` (7)                                                                                                                                                                                          |
| `subscriptions.ts` | `/subscriptions` | `GET /`, `POST /`, `PATCH /`, `DELETE /`, `PATCH /batch`, `POST /parse-opml`, `POST /import`, `GET /export` (8)                                                                                                                                                                                                          |
| `entries.ts`       | `/entries`       | `GET /`, `POST /`, `POST /preview`, `GET /readability`, `POST /stream`, `GET /check-new`, `POST /tags/query`, `GET /read-histories/:id`, `GET /transcription`, `GET /inbox`, `POST /inbox`, `DELETE /inbox` (12)                                                                                                         |
| `reads.ts`         | `/reads`         | `GET /`, `POST /`, `DELETE /`, `POST /all`, `GET /total-count` (5)                                                                                                                                                                                                                                                       |
| `collections.ts`   | `/collections`   | `GET /`, `POST /`, `DELETE /` (3)                                                                                                                                                                                                                                                                                        |
| `categories.ts`    | `/categories`    | `PATCH /`, `DELETE /` (2)                                                                                                                                                                                                                                                                                                |
| `lists.ts`         | `/lists`         | `GET /:id`, `GET /`, `POST /`, `PATCH /`, `DELETE /`, `POST /feeds`, `DELETE /feeds` (7)                                                                                                                                                                                                                                 |
| `actions.ts`       | `/actions`       | `GET /`, `PUT /` (2)                                                                                                                                                                                                                                                                                                     |
| `inboxes.ts`       | `/inboxes`       | `GET /`, `GET /list`, `POST /`, `PUT /`, `DELETE /`, `POST /email`, `POST /webhook` (7)                                                                                                                                                                                                                                  |
| `discover.ts`      | `/discover`      | `POST /`, `GET /rsshub`, `GET /rsshub-route`, `GET /rsshub-analytics` (4)                                                                                                                                                                                                                                                |
| `trending.ts`      | `/trending`      | `GET /feeds` (1)                                                                                                                                                                                                                                                                                                         |
| `profiles.ts`      | `/profiles`      | `GET /:id`, `POST /batch` (2)                                                                                                                                                                                                                                                                                            |
| `settings.ts`      | `/settings`      | `GET /`, `PATCH /` (2)                                                                                                                                                                                                                                                                                                   |
| `upload.ts`        | `/upload`        | `POST /avatar`, `POST /chat-attachment` (2)                                                                                                                                                                                                                                                                              |
| `messaging.ts`     | `/messaging`     | `POST /token`, `GET /tokens`, `POST /test` (3)                                                                                                                                                                                                                                                                           |
| **Total**          | —                | **~72 endpoints across 16 route files**                                                                                                                                                                                                                                                                                  |

### `src/db/schema/` — Drizzle ORM schema (15 tables)

| File               | Tables                                                         | Notes                       |
| ------------------ | -------------------------------------------------------------- | --------------------------- |
| `users.ts`         | `users`, `sessions`, `accounts`, `verifications`, `two_factor` | better-auth identity tables |
| `feeds.ts`         | `feeds`                                                        | RSS feed metadata           |
| `entries.ts`       | `entries`                                                      | feed entries                |
| `subscriptions.ts` | `subscriptions`                                                | user-feed subscriptions     |
| `reads.ts`         | `read_status`, `push_tokens`                                   | read state + push tokens    |
| `collections.ts`   | `collections`                                                  | collections                 |
| `lists.ts`         | `lists`                                                        | curated lists               |
| `inboxes.ts`       | `inboxes`                                                      | email inboxes               |
| `actions.ts`       | `actions`                                                      | action rules (webhooks)     |
| `settings.ts`      | `settings`                                                     | user settings               |
| `relations.ts`     | (relations only)                                               | Drizzle relations graph     |
| `index.ts`         | (barrel)                                                       | re-exports all tables       |

### `drizzle/` — Generated migrations (artifact, committed snapshots)

- `0000_certain_jimmy_woo.sql` — initial migration
- `0001_condemned_the_enforcers.sql` 和 `0001_settings_per_tab_timestamps.sql` 兩個檔案衝突 (both 0001 prefix)
- `0002_harsh_morbius.sql` 存在（Migration 0001 衝突待合併，0002 尚未 apply 至 DB）
- `meta/0000_snapshot.json`, `meta/_journal.json` — Drizzle Kit metadata

### `tests/` — Vitest suite

- `setup.ts` — global setup (loads `.env.test`, mocks `@hono/node-server`, `hono-rate-limiter`, `db` chainable mock)
- `helpers.ts` — test helpers
- `results.json` — JSON test reporter output (generated)
- `*.test.ts` (18 files, ~412 tests total):
  - `auth.test.ts` (77), `entries.test.ts` (60), `subscriptions.test.ts` (31), `lists.test.ts` (29), `inboxes.test.ts` (28), `feeds.test.ts` (24), `reads.test.ts` (20), `discover.test.ts` (17), `messaging.test.ts` (15), `trending.test.ts` (15), `upload.test.ts` (13), `collections.test.ts` (12), `actions.test.ts` (11), `categories.test.ts` (10), `settings.test.ts` (10), `profiles.test.ts` (10), `rsshub.test.ts` (0), `analytics.test.ts` (0)
- `specs/*.spec.ts` (18 files) — API endpoint spec definitions (`ApiEndpointSpec[]`) consumed by tests: `auth.spec.ts` (22 endpoint specs, defines `ApiEndpointSpec` type), `entries.spec.ts` (12), `subscriptions.spec.ts` (8), `lists.spec.ts` (7), `inboxes.spec.ts` (7), `feeds.spec.ts` (7), `reads.spec.ts` (5), `rsshub.spec.ts` (6), `discover.spec.ts` (4), `messaging.spec.ts` (3), `collections.spec.ts` (3), `trending.spec.ts` (1), `actions.spec.ts` (2), `categories.spec.ts` (2), `settings.spec.ts` (2), `upload.spec.ts` (2), `profiles.spec.ts` (2), `analytics.spec.ts` (2)

### `data/uploads/`, `uploads/` — runtime upload dirs (generated, gitignored)

### `dist/` — build output (generated artifact, not committed)

### `apps/ota/`, `apps/ssr/` — empty stub dirs with only `node_modules/` (symlinks/workspace artifacts; real code is in `apps/ota` and `apps/ssr`)

---

## apps/ssr — Fastify SSR Server (`@follow/ssr`)

> Fastify SSR server serving login/register + share pages + web SPA static files. Cloudflare Workers compatible. Entry: `index.ts`.

### Root configs

- `package.json` — `@follow/ssr`
- `index.ts` — server entry
- `worker-entry.ts`, `worker-app.ts` — Cloudflare Worker entry
- `wrangler.jsonc` — Cloudflare config
- `vite.config.mts`, `tsdown.config.ts`, `tsdown.worker.config.ts` — build configs
- `tailwind.config.ts`, `postcss.config.cjs` — styling
- `tsconfig.json` — TS config
- `vercel.json` — Vercel config
- `global.ts` — global definitions
- `Dockerfile` — SSR web container build (`node:26-alpine` → production image)
- `client/` — client-side app (login, register, share pages, query hooks)
- `.env.example` — env template
- `index.html` — HTML template
- `note.md` — notes
- `api/index.ts` — API route handler

### `src/`

- `global.d.ts` — type defs
- `meta-handler.ts`, `meta-handler.map.ts` — metadata handlers
- `lib/api-client.ts` — API client
- `lib/load-env.ts`, `lib/load-env.worker.ts` — env loaders
- `lib/dev-vite.ts` — dev Vite integration
- `lib/not-found.ts` — 404 handler
- `lib/seo.ts` — SEO helpers
- `lib/worker-request-context.ts` — Worker request context
- `lib/og/` — OG image generation: `fonts.ts` (+worker), `render-to-image.ts` (+worker), `resvg-wasm-shim.ts`
- `lib/platform-service.ts` — type documentation for platform-specific services
- `router/global.ts` — global router (integrates `customGetProviders` plugin from `forage` auth)
- `router/og/` — OG image routes: `__base.tsx`, `feed.tsx`, `list.tsx`, `user.tsx`, `index.ts`

### `client/` — client-side app

- `atoms/`, `components/`, `hooks/`, `initialize/`, `lib/`, `providers/`, `styles/`, `@types/`
- `modules/login/index.tsx` — login module
- `query/` — `auth.ts`, `entries.ts`, `feed.ts`, `list.ts`, `users.ts` (includes `FALLBACK_PROVIDERS` for auth)
- `pages/` — file-based routes:
  - `layout.tsx`
  - `(login)/layout.tsx`, `(login)/login/index.tsx` (+`metadata.ts`), `(login)/register.tsx`, `(login)/forget-password.tsx`, `(login)/reset-password.tsx`
  - `(main)/index.tsx`, `(main)/layout.tsx`
  - `(main)/share/feeds/[id]/index.tsx` (+metadata), `(main)/share/lists/[id]/index.tsx` (+metadata), `(main)/share/users/[id]/index.tsx` (+metadata)

### `dist/`, `node_modules/` — generated/not committed

### `scripts/`, `helper/`, `public/` — support dirs

---

## apps/landing — Next.js Landing Page (`@follow/landing`)

> Next.js App Router site at `follow.is`.

- `package.json` — `@follow/landing` v0.1.0
- `worker/index.js` — Cloudflare Worker
- `plugins/` — Next.js plugins
- `public/` — static assets
- `src/app/` — App Router:
  - `layout.tsx`, `globals.css`, `init.ts`, `InitInClient.ts`, `ClientInit.tsx`, `robots.ts`
  - `[locale]/layout.tsx`, `[locale]/page.tsx`, `[locale]/error.tsx`
  - `[locale]/download/page.tsx`, `[locale]/pricing/page.tsx`, `[locale]/privacy-policy/page.tsx`, `[locale]/terms-of-service/page.tsx`
  - `apple-app-site-association/route.ts`, `discover-sources/route.ts`
- `src/atoms/` — jotai atoms
- `src/components/` — `brand/`, `common/`, `hoc/`, `layout/`, `ui/`, `widgets/`
- `src/constants/` — constants
- `src/hooks/` — `biz/` (use-github-star), `common/`, `shared/`
- `src/i18n/` — i18n config
- `src/legal/` — bundled legal markdown
- `src/lib/` — libs
- `src/messages/` — i18n messages
- `src/providers/` — `root/`, `shared/`
- `src/styles/` — styles

---

## apps/mobile — React Native Mobile App (`@follow/mobile`)

> Expo + React Native (iOS/Android). `main: src/main.tsx`.

### Root configs

- `package.json` — `@follow/mobile` v0.5.4
- `native/` — `android/`, `ios/` (native modules: `Controllers/`, `Extensions/`, `Models/`, `Modules/`, `Packages/`, `Utils/`)
- `ios/` — Xcode project (`Folo.xcodeproj`, `Folo.xcworkspace`, `Folo/`, `Assets.xcassets`)
- `assets/` — `font/`, `ios-native/`
- `build/`, `code-signing/` — build/signing (generated)
- `changelog/` — per-version changelogs (generated)
- `e2e/` — Maestro flows: `flows/android/`, `flows/ios/`, `flows/shared/` (+ `run-maestro.sh`, `README.md`)
- `scripts/` — `apply-changelog.ts`, `apply-release-config.ts` (+impl +test), `app-config.base.test.ts`, `e2e-prod-ios-auth-bootstrap.ts`, `expo-update.ts`
- `plugins/` — Expo plugins
- `web-app/` — `package.json`, `html-renderer/` (Vite-based RN HTML renderer)

### `src/`

- `main.tsx` — app entry
- `atoms/` — `hooks/`, `settings/`
- `components/` — `common/`, `errors/`, `icons/`, `layouts/`, `native/`, `ui/`
- `constants/` — constants
- `database/index.ts` — local DB
- `hooks/` — hooks
- `icons/` — generated RN icons
- `initialize/` — init
- `interfaces/` — `settings/` + interfaces
- `lib/` — `native/`, `navigation/` + libs
- `polyfill/` — RN polyfills
- `providers/` — `AppleIAPProvider.tsx`, `FontScalingProvider.tsx`, `migration.tsx`, `ServerConfigsLoader.tsx`, `index.tsx`
- `spec/` — spec
- `store/image/` — `hooks.ts`, `store.ts`
- `theme/` — theming
- `@types/` — type defs
- `screens/` — file-based routes:
  - `+native-intent.tsx`, `OnboardingScreen.tsx`, `PlayerScreen.tsx`
  - `(headless)/DebugScreen.tsx`, `(headless)/(debug)/markdown.tsx`, `(headless)/(debug)/text.tsx`
  - `(modal)/` — `LoginScreen.tsx`, `ProfileScreen.tsx`, `FollowScreen.tsx`, `ListScreen.tsx`, `EditEmailScreen.tsx`, `ForgetPasswordScreen.tsx`, `RsshubFormScreen.tsx`, `TwoFactorAuthScreen.tsx`, `DiscoverSettingsScreen.tsx`, `onboarding/EditProfileScreen.tsx`, `onboarding/SelectReadingModeScreen.tsx`
  - `(stack)/` — `(tabs)/index.tsx`, `(tabs)/discover.tsx`, `(tabs)/subscriptions.tsx`, `(tabs)/settings.tsx`; `entries/[entryId]/EntryDetailScreen.tsx`, `feeds/[feedId]/FeedScreen.tsx`, `recommendation/RecommendationCategoryScreen.tsx`
- `modules/` (20 modules): `ai/`, `context-menu/`, `debug/`, `dialogs/`, `discover/` (+search-tabs), `entry-content/` (+pull-up-navigation), `entry-list/` (+templates), `feed/`, `list/`, `login/`, `onboarding/` (+hooks), `ota/` (+`__tests__`), `player/`, `review-prompt/`, `rsshub/`, `screen/` (+hooks), `settings/` (+components, hooks, routes), `spotlight/`, `subscription/` (+items)

---

## apps/ota — OTA Update Service (`@follow/ota`)

> Cloudflare Worker serving desktop/mobile update manifest, downloads, and code-signing policy. Entry: `src/index.ts`.

- `package.json` — `@follow/ota`
- `src/index.ts` — Hono app + `scheduled()` (syncs GitHub releases & store versions)
- `src/env.ts` — `Env` interface (KV, R2, GitHub, sync token, signing key)
- `src/lib/` — `archive.ts`, `code-signing.ts`, `constants.ts`, `desktop.ts`, `github.ts`, `kv.ts`, `manifest.ts`, `policy.ts`, `r2.ts`, `request.ts`, `schema.ts`, `store-version.ts`, `sync.ts`, `version.ts`
- `src/routes/` — 6 route files:
  - `manifest.ts` — `GET /manifest`
  - `assets.ts` — `GET /assets/*` (R2)
  - `download.ts` — `GET /download/desktop/macos/dmg`, `/download/desktop/windows/exe`, `/download/desktop/linux/appimage`, `/download/mobile/android/apk`
  - `policy.ts` — `GET /policy`
  - `versions.ts` — `GET /versions`
  - `internal.ts` — `POST /internal/sync`, `GET /internal/health`
- `src/__tests__/` — `manifest.test.ts`, `policy.test.ts`, `schema.test.ts`, `sync.test.ts`, `version.test.ts`

---

## apps/cli — Folo CLI (`folocli`)

> Terminal client for structured automation. Entry: `src/index.ts`.

- `package.json` — `folocli` v0.0.5
- `src/index.ts` — commander program (`-f, --format`, `--api-url`, `--token`, `--verbose`)
- `src/command.ts`, `src/config.ts`, `src/client.ts`, `src/args.ts` (+test), `src/output.ts` (+test), `src/browser-login.ts` (+test)
- `src/commands/` — 10 commands: `auth.ts`, `collection.ts`, `entry.ts`, `feed.ts`, `list.ts`, `opml.ts`, `search.ts`, `subscription.ts`, `timeline.ts`, `unread.ts`
- `src/cli.e2e.test.ts` — E2E test

---

## packages/ — Internal Packages

### `packages/internal/` — Shared libraries (consumed by desktop, mobile, ssr)

| Package              | Path              | Purpose                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| -------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `@follow/shared`     | `shared/src/`     | Cross-platform shared: `auth.ts`, `auth-cookie.ts`, `bridge.ts`, `constants.ts`, `electron.ts`, `env.{common,desktop,rn,ssr}.ts`, `event.ts`, `language.ts`, `queue.ts`, `review-prompt.ts` (+test), `scroll-mark-read.ts` (+test), `spotlight.ts` (+test), `settings/` (`constants`, `defaults`, `hook`, `interface`)                                                                                                                                                                                                                                                                                                                                             |
| `@follow/components` | `components/src/` | Shared React UI: `atoms/`, `common/Focusable/`, `constants/`, `hooks/`, `icons/`, `providers/`, `utils/`, `ui/` (55+ widgets: avatar, button, card, checkbox, collapse, context-menu, datetime, divider, drop-zone, effect, form, hover-card, icon, input, json-highlighter, katex, kbd, key-value-editor, label, lexical-rich-editor, link, loading, markdown, marquee, masonry, navigation-menu, platform-icon, popover, portal, progress, progressive-blur, radio-group, scroll-area, segment, select, sheet, shiny-text, shrinking-focus-border, skeleton, slider, switch, table, tabs, toast, tooltip, typography, z-index, auto-resize-height, avatar-group) |
| `@follow/store`      | `store/src/`      | Shared jotai store: `context.ts`, `hydrate.ts`, `reset.ts`, `lib/` (`base`, `helper`, `stream`), `constants/` (`app`, `onboarding`), `morph/` (`api`, `db-store`, `store-db`), `modules/` (`action`, `collection`, `entry`, `feed`, `image`, `inbox`, `list`, `subscription`, `summary`, `translation`, `unread`, `user` — each with `getter/hooks/store/types`), `@types/`                                                                                                                                                                                                                                                                                        |
| `@follow/database`   | `database/src/`   | Drizzle DB for desktop/RN: `db.ts`, `db.desktop.ts`, `db.rn.ts`, `DatabaseSource.js`, `constant.ts`, `migrator.ts`, `ResourceLock.ts`, `types.ts`, `schemas/` (`index.ts`, `types.ts`), `services/` (`collection`, `entry`, `feed`, `image`, `inbox`, `list`, `subscription`, `summary`, `translation`, `unread`, `user` + `internal/base`, `internal/utils`), `drizzle/` — 38 migrations `0000`–`0037` + `meta/` snapshots + `migrations.js`                                                                                                                                                                                                                      |
| `@follow/hooks`      | `hooks/src/`      | Shared React hooks: `factory/createHTMLMediaHook.ts`, `internal/for-theme.ts`, `optimistic/` (`config`, `index`, `strategies`, `types`, `useOptimisticMutation`), `useAnyPointDown`, `useControlled`, `useCountDown`, `useDark`, `useElementWidth`, `useInputComposition`, `useInterval`, `useIsOnline`, `useLongPress`, `useMeasure`, `useOnce`, `usePageVisibility` (+ more)                                                                                                                                                                                                                                                                                     |
| `@follow/utils`      | `utils/src/`      | Shared utils: `attribution`, `bind-this`, `chain`, `cjk`, `color`, `dom`, `duration`, `environment`, `event-bus` (`.rn.ts`/`.ts`), `headers` (+test), `html`, `img-proxy`, `jotai`, `json-codec`, `language` (+spec), `link-parser`, `lru-cache` (+test), `noop`, `ns`, `path-parser` (+test), `react`, `resize`, `scroller`, `spotlight`, `url-builder`, `url-for-video`, `utils` (+spec), `data-structure/` (`index`, `set`)                                                                                                                                                                                                                                     |
| `@follow/models`     | `models/src/`     | `index.ts`, `rsshub.ts` — shared type models                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `@follow/constants`  | `constants/src/`  | `app.ts`, `auth-providers.ts`, `enums.ts`, `index.ts`, `rsshub.ts`, `social.ts`, `tabs.tsx`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `@follow/atoms`      | `atoms/src/`      | `atoms/user.ts`, `helper/setting.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `@follow/tracker`    | `tracker/src/`    | Analytics: `adapters/` (`base`, `firebase`, `posthog`, `proxy`, `index`), `enums.ts`, `manager.ts`, `tracker-points.ts`, `track-manager.ts`, `types.ts`, `utils.ts`, `index.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `@follow/logger`     | `logger/`         | `electron.ts`, `web.ts` — logger per platform                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `@follow/types`      | `types/`          | `global.d.ts`, `react-global.d.ts`, `vite-env.d.ts` — ambient type defs                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

### `packages/configs/` — Shared build/styling configs

- `tailwindcss/` — shared Tailwind config
- `node_modules/` contains `@egoist/tailwindcss-icons`, `@iconify-json/*`, `tailwindcss-safe-area` (generated)

### `packages/readability/` — Mozilla Readability fork (`@follow-app/readability`)

- `package.json`, `src/index.ts` — patched `@mozilla/readability` with XSS Prevention sanitization via DOMPurify (see `patches/@mozilla__readability@0.6.0.patch`)
- `dist/`, `.turbo/` — generated artifacts

---

## scripts/ — Build & Test Scripts

### Root scripts

- `build.sh` — unified build script
- `copy-translation.ts` — locale copy utility
- `increment-build-id.sh` — bump mobile build id (lint-staged hook)
- `lib.ts` — shared script lib
- `mitproxy.py` / `run-proxy.sh` — MITM proxy for debugging
- `skip-main-app-vercel-build.sh` — Vercel build skip
- `svg-to-rn.ts` — convert SVG to RN icons
- `update-icon.ts` — icon update utility

### `scripts/forage/` — Server dev & test tooling

- `setup-dev.sh` — dev environment setup (Docker, migrations, serialize-error fix)
- `run-unit-tests.sh` — vitest wrapper (382 pass, mock-based)
- `test-endpoints.sh` — HTTP endpoint smoke tests (orchestrator, shared auth session)
- `test-auth.sh` — auth flow integration tests (10 tests)
- `test-crud-1.sh` — feeds/subs/categories/lists integration tests (51 tests)
- `test-crud-2.sh` — entries/reads/collections/actions integration tests (43 tests)
- `test-lib.sh` — shared test lib (check, check_json_field, check_no_5xx, auth_setup, auth_curl, print_summary)
- `test-public.sh` — public endpoint tests (7 tests)
- `test-web-cors.sh` — CORS preflight + auth flow + authenticated endpoint tests

---

## docs/ — Documentation

### `docs/logs/` — Unified Task Logs (per `rule.md`, `YYYY-MM-DD/`)

- `2026-06-24/` — `backend-api-requirements.md`, `route-implementation-plan.md`, `route-implementation-execution-plan.md`, `tdd-plan.md`, `tdd-execution-plan.md`, `tdd-fix-plan.md`
- `2026-06-25/` — `round3-summary.md`, `round4-summary.md`, `round5-summary.md`
- `2026-06-26/` — `server-dev-handover.md`, `server-docker-bundle-handover.md`, `server-remaining-issues.md`, `ssr-login-empty-auth-providers-handover.md`, `web-extraction-from-desktop-renderer.md`

### `docs/web-extraction/` — Web extraction plans & reviews

- `architecture-report.md`, `area-1-plan.md`, `area-2-plan.md`, `area-3-plan.md`, `review-1-architecture.md`, `review-1-round2.md`, `review-2-completeness.md`, `review-2-round2.md`

### `docs/superpowers/` — Design specs & plans

- `plans/2026-04-10-ota.md`, `plans/2026-04-11-desktop-ota-unification.md`
- `specs/2026-04-10-ota-design.md`, `specs/2026-04-11-desktop-ota-unification-design.md`

---

## data/ — Runtime Data (Docker bind mounts, NOT committed)

- `postgresql/` — PostgreSQL data (bind mount for `follow-postgres`, port 5433)
- `redis/` — Redis data (bind mount for `follow-redis`, port 6379)
- `uploads/` — user-uploaded files (bind mount for server → `/app/uploads`)
- `config/.env.example` — docker env template

---

## Other Root Dirs

- `locales/` — i18n message bundles: `ai/`, `app/`, `common/`, `errors/`, `external/`, `lang/`, `mobile/`, `native/`, `settings/`, `shortcuts/`
- `icons/mgc/` — icon source assets
- `patches/` — vendored patches: `@microflash__remark-callout-directives.patch`, `@mozilla__readability@0.6.0.patch`, `@pengx17__electron-forge-maker-appimage.patch`, `daisyui@4.12.24.patch`, `re-resizable@6.11.2.patch`, `react-native-sheet-transitions.patch`, `react-native-track-player@4.1.1.patch`, `workbox-precaching.patch`
- `plugins/` — root plugins (`eslint/`, `utils.js`)
- `api/vercel_webhook.ts` — Vercel webhook endpoint
- `wiki/contribute-i18n.md` — i18n contribution wiki
- `.github/` — CI/CD:
  - `workflows/` — `build-android.yml`, `build-desktop.yml`, `build-ios.yml`, `build-ios-development.yml`, `build-web.yml`, `deploy-cloudflare-desktop.yml`, `deploy-cloudflare-landing.yml`, `deploy-cloudflare-ssr.yml`, `publish-ota.yml`, `lint.yml`, `pr-title-check.yml`, `issue-labeler.yml`, `similar-issues.yml`, `sync.yaml`, `tag.yml`, `translator.yml`
  - `scripts/` — `build-ota-release.mjs` (+test), `extract-release-info.mjs`, `resolve-desktop-release-config.mjs` (+test), `resolve-mobile-release-config.mjs` (+test), `trigger-ota-sync.mjs` (+test), `upload-mas-pkg.sh`
  - `actions/setup-version/`, `actions/setup-xcode/` — reusable actions
  - `ISSUE_TEMPLATE/`, `prompts/`, `dependabot.yaml`, `copilot-instructions.md`, `PULL_REQUEST_TEMPLATE.md`, `advanced-issue-labeler.yml`
- `.agents/`, `.claudito/`, `.codebase-memory/` — agent/memory scratch (generated, not committed)
- `.vscode/` — editor config
- `.turbo/` — turbo cache (generated)
- `node_modules/` — (not committed)

---

## Key Configuration Files (Consolidated)

| File                                                                              | Purpose                                                  |
| --------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `package.json`                                                                    | monorepo root, pnpm 10.17.0, turbo scripts               |
| `pnpm-workspace.yaml`                                                             | workspace globs, catalog, overrides, patchedDependencies |
| `pnpm-lock.yaml`                                                                  | lockfile (generated)                                     |
| `.npmrc`                                                                          | shamefully-hoist, hoisted linker, save-exact             |
| `turbo.json`                                                                      | turbo pipelines                                          |
| `tsconfig.json`                                                                   | root TS config                                           |
| `eslint.config.mjs`                                                               | ESLint flat config                                       |
| `vitest.workspace.ts`                                                             | Vitest workspace                                         |
| `docker-compose.yml`                                                              | prod stack (postgres + redis + server + web)             |
| `docker-compose-dev.yml`                                                          | dev infra (postgres + redis + web)                       |
| `apps/forage/.env.example`                                                        | server env template                                      |
| `apps/forage/drizzle.config.ts`                                                   | Drizzle Kit config                                       |
| `apps/forage/esbuild.config.mjs`                                                  | server production bundler                                |
| `apps/forage/vitest.config.ts`                                                    | server Vitest config                                     |
| `apps/forage/Dockerfile`                                                          | server container build                                   |
| `apps/ssr/Dockerfile`                                                             | SSR web container build                                  |
| `apps/desktop/forge.config.cts`                                                   | Electron Forge makers                                    |
| `apps/desktop/electron.vite.config.ts`                                            | Electron-Vite config                                     |
| `apps/mobile/package.json`                                                        | Expo app config                                          |
| `rule.md`                                                                         | Development S.O.P. (mandatory)                           |
| `task.md` / `memory.md` / `plan.md` / `handover.md` / `maintenance_docs_guide.md` | maintenance docs                                         |

---

## Generated / Artifact Directories (NOT committed)

- `node_modules/` (all levels)
- `apps/*/dist/`, `apps/*/out/`, `apps/*/build/`
- `apps/desktop/changelog/`, `apps/mobile/changelog/`, `apps/desktop/release.json`, `apps/desktop/release-plan.json`
- `apps/forage/dist/`, `apps/forage/drizzle/meta/` (snapshots), `apps/forage/tests/results.json`, `apps/forage/server.log`, `apps/forage/uploads/`, `apps/forage/data/uploads/`
- `apps/mobile/build/`, `apps/mobile/code-signing/`
- `packages/*/dist/`, `packages/*/.turbo/`
- `data/postgresql/`, `data/redis/`, `data/uploads/`
- `.turbo/`, `.agents/`, `.claudito/`, `.codebase-memory/`
- `serialize-error-13.0.1.tgz` — vendored tarball (committed by necessity)
