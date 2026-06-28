---
project: Folo
updated: 2026-06-28
---

# Project Plan — Folo

Mid-to-long term milestone document. Records high-level goals and major phase completion status.
Detailed task breakdowns belong in `task.md`.

## Phase Status Overview

| Phase | Name                           | Status   | Start      | End        |
| ----- | ------------------------------ | -------- | ---------- | ---------- |
| 1     | Backend API Implementation     | COMPLETE | 2026-06-24 | 2026-06-26 |
| 2     | Web Extraction (Desktop → SPA) | COMPLETE | 2026-06-26 | 2026-06-26 |
| 3     | Docker Bundle (esbuild)        | PENDING  | —          | —          |
| 4     | Production Hardening           | PLANNED  | —          | —          |
| 5     | Future / Ecosystem             | TBD      | —          | —          |

---

## Phase 1: Backend API Implementation

### Summary

Built a complete REST API server using Hono + Drizzle ORM + better-auth + pg-boss.
5 rounds of iterative implementation (R1–R5) across 3 days.

### Completed

- **72 endpoints** across **16 route files** — full CRUD for feeds, subscriptions, categories, lists, entries, reads, collections, actions, inboxes, profiles, settings, upload, messaging, discover, trending, and auth
- **Feed Discovery API** ✅ COMPLETED — `GET /feeds?url=...` auto-fetches and parses RSS/Atom feeds when not in DB (see AD-11)
- **Feed Crawler Phase 1-3** ✅ COMPLETED — RSS parser categories/language/media extraction, entry dedup with uniqueIndex, crawler hardening (HTTP status, singletonKey, retry, error logging, entry cap 500, batch boss.insert), type alignment (AttachmentsModel.size_in_bytes), conditional GET (checkedAt, ttl, etagHeader, lastModifiedHeader)

- **XSS Prevention (packages/readability)** ✅ COMPLETED
- **test-endpoints.sh PATH→EP_PATH rename** ✅ COMPLETED (commit 13be4748d)

- **15 DB tables** via Drizzle ORM (users, sessions, accounts, verifications, twoFactor, feeds, subscriptions, categories, lists, listFeeds, entries, reads, collections, inboxes, pushTokens)
- **pg-boss job queue** for background feed refresh with exponential backoff
- **Resend email stub** with `SKIP_EMAIL` env toggle (local dev mode)
- **Local file storage** for avatars and chat attachments under `apps/forage/uploads/`
- **better-auth integration** with email/password, magic link, 2FA, and OAuth placeholder (cookie-based sessions via `better-auth.session_token`)
- **382 unit tests passing** (Vitest, mock-based — no real DB needed)
- **111 integration tests passing** (curl-based, against running server)
- **7 security fixes** applied across R4–R5 (SSRF prevention x2, path traversal, private subscription filter, listId ownership check, LIKE wildcard injection, inbox entry exposure, **XSS prevention**)

- **Dev tooling**: setup script, 5 test scripts, test orchestrator with shared auth session

### Deferred (from R3–R5 review)

- Input validation hardening: string max lengths, array bounds, date validation
- Rate limiting for batch/refresh endpoints
- Request body size limits for OPML parse/import, inbox email/webhook
- Magic-byte validation for chat attachments (defense-in-depth)
- Timing-safe inbox secret comparison
- `isCollection` parameter handling in POST /entries
- Messaging push notifications (FCM/APNs) — 3 endpoints are no-op stubs
- 30 `.todo` unit tests to implement
- Spec files update to match implementation decisions

### Known Issues (P0/P1)

See `docs/logs/2026-06-26/server-remaining-issues.md` for full details.

| #   | Severity | Issue                                                                                       | File                |
| --- | -------- | ------------------------------------------------------------------------------------------- | ------------------- |
| 1   | P0 ✅    | `serialize-error` version conflict — server fails to start after `pnpm install` ✅ RESOLVED | root `package.json` |
| 2   | P0 ⏳    | `isarray@1.0.44` yanked — workspace-wide `pnpm install` fails                               | lockfile            |
| 3   | P1       | POST /collections with nonexistent entryId returns 500                                      | `collections.ts`    |
| 4   | P1       | POST /entries/stream with empty ids array returns 500                                       | `entries.ts`        |

---

## Phase 2: Web Extraction (Desktop Renderer → Standalone Web SPA)

### Summary

Extracted the Electron desktop renderer as a standalone web SPA.
The codebase was 95%+ web-ready thanks to existing platform abstraction (`IN_ELECTRON`, `WEB_BUILD`, `ipcServices?.`).

### Completed

- **Platform abstraction layer** validated and extended: `IN_ELECTRON`, `ELECTRON_BUILD`, `WEB_BUILD` constants with Vite dead-code elimination across 35+ files
- **IPC fallback pattern**: `ipcServices?.method().catch(...)` — optional chaining safely returns `undefined` on web (25+ call sites, no runtime crashes)
- **`native-menu.web.ts`**: web stub for Electron context menus (no-op)
- **`platform-service.ts`**: type documentation for platform-specific services
- **`image-referer*.ts`**: image referer service abstractions for SSR proxy
- **`img-proxy.ts` refactoring (G-32/G-33)** ✅ COMPLETED — consolidated image proxy logic across packages (`packages/internal/utils/src/img-proxy.ts`, `apps/desktop/layer/renderer/src/lib/img-proxy.ts`)
- **SSR routing split**: `/login`, `/register`, `/share/*` served by SSR (Fastify + template injection); all other routes served by desktop web build SPA (sirv static)
- **Docker support**: `apps/ssr/Dockerfile` builds SSR + web SPA in Docker, serves on port 2234
- **Phantom dependency fixes**: added `kolorist`, `linkedom`, `ast-kit`, `fast-glob` as explicit devDependencies for Docker strict-mode pnpm
- **`.npmrc` copied to Docker** to enable `shamefully-hoist=true` (prevents ~80+ phantom dependency errors)
- **CORS/Auth fixes**: `AUTH_TRUSTED_ORIGINS` env var, `x-token` and `folo-referral-code` headers allowed
- **AISpline 3D model → icon fallback** ✅ COMPLETED — replaced heavy 3D model with lightweight icon component for better web performance
- **SSR login/register auth providers** ✅ COMPLETED — `customGetProviders` plugin enabled at `auth/index.ts:132`; login/register pages render with auth buttons
- **SSR login metadata.ts try/catch** ✅ COMPLETED — added error handling for metadata fetching
- **SSR login conditional img rendering** ✅ COMPLETED — conditional image rendering in login pages
- **cmdn.tsx / useEntryActions / about.tsx web fixes** ✅ COMPLETED — web platform compatibility fixes for desktop-only features

### Architecture

```
Browser Client → SSR/Web Server (Fastify, :2234)
                   ├── /login, /register, /share/* → SSR templates
                   └── /* → Desktop web build SPA (sirv static)
                              └── API calls → Server (Hono, :3000)
```

### Deferred

- Responsive web layout (current UI is desktop-optimized)
- Web push notifications (needs server VAPID support)
- Desktop phantom dependency cleanup (~80+ undeclared runtime deps in `apps/desktop/package.json`)

### Known Issues

- **SSR login/register auth provider support**: ✅ COMPLETED — `customGetProviders` plugin enabled at `auth/index.ts:132`. Login/register pages render with auth buttons.

---

## Phase 3: Docker Bundle (Next)

### Goals

Replace the current `pnpm install`-based Dockerfile with an esbuild single-file bundle approach.

| Metric                 | Current                             | Target                |
| ---------------------- | ----------------------------------- | --------------------- |
| Docker build time      | ~60s (pnpm install)                 | ~2s (COPY 1 file)     |
| Image size             | ~300MB (node_modules)               | ~50MB (node + bundle) |
| pnpm install in Docker | Required                            | Not required          |
| Monorepo coupling      | High (lockfile, patches, workspace) | None                  |

### Blockers

| Item                               | Status      | Notes                                                                                                                           |
| ---------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `serialize-error` version conflict | ✅ RESOLVED | root `package.json` upgraded to 13.0.1                                                                                          |
| `isarray@1.0.44` yanked            | ⏳ PENDING  | workspace-wide `pnpm install` fails; workaround: `pnpm install --filter @follow/forage`                                         |
| Migration 0001 conflict            | ⏳ PENDING  | `0001_condemned_the_enforcers.sql` + `0001_settings_per_tab_timestamps.sql` both 0001 prefix; needs rename                      |
| Migration 0002 not applied         | ⏳ PENDING  | `0002_harsh_morbius.sql` (feeds 4 columns: checkedAt, ttl, etagHeader, lastModifiedHeader) not yet applied to Docker PostgreSQL |

### Approach

- esbuild bundles `apps/forage/src/index.ts` into single `dist/server.bundle.js`
- All dependencies are pure JS — no native addons (pg, drizzle-orm, pg-boss, redis, better-auth, fast-xml-parser, hono are all pure JS)
- `pg-native` externalized (optional pg native binding)
- `@follow-app/readability` workspace package inlined directly from TS source
- Drizzle migrations handled separately (init container or entrypoint)

### Implementation Steps

1. Create `apps/forage/esbuild.config.mjs`
2. Add `build:bundle` script to `apps/forage/package.json`
3. Test bundle: `node dist/server.bundle.js` + full endpoint smoke test
4. Rewrite `apps/forage/Dockerfile` as single `COPY bundle + node`
5. Update `docker-compose.yml` to use pre-built bundle

---

## Phase 4: Production Hardening

### P0 — Blocking Fixes

| #   | Issue                                | Impact                                                                           | Status       |
| --- | ------------------------------------ | -------------------------------------------------------------------------------- | ------------ |
| 1   | `serialize-error` version conflict   | Server fails to start after any `pnpm install`                                   | ✅ RESOLVED  |
| 2   | `isarray@1.0.44` yanked              | Workspace-wide `pnpm install` impossible                                         | ⏳ PENDING   |
| 3   | SSR auth `customGetProviders` plugin | `/better-auth/get-providers` returned 404; SSR login UI showed no auth providers | ✅ COMPLETED |
| 4   | Migration 0001 conflict              | Two `0001_*.sql` files with same prefix                                          | ⏳ PENDING   |
| 5   | Migration 0002 not applied           | `0002_harsh_morbius.sql` not applied to Docker PostgreSQL                        | ⏳ PENDING   |
| 6   | Image Referer IPC Service            | Blocking SSR image proxy feature                                                 | ✅ COMPLETED |

### P1 — Server Bugs (500 errors)

| #   | Endpoint             | Trigger             | Fix                                                |
| --- | -------------------- | ------------------- | -------------------------------------------------- |
| 3   | POST /collections    | Nonexistent entryId | Add FK pre-check, return 404                       |
| 4   | POST /entries/stream | Empty ids array     | Guard against empty array before Drizzle `inArray` |

### Security Hardening

- Input validation: string `.max(N)`, array `.max(N)`, date validation across all Zod schemas
- Rate limiting: batch endpoints (OPML import, feed refresh, entries/stream, reads/all)
- Request body size limits: Hono body size middleware
- Magic-byte validation for chat attachments
- Timing-safe inbox secret comparison (`crypto.timingSafeEqual`)
- Feed subscription URL protocol whitelist (`http:`, `https:` only)
- Media/attachments schema validation in webhook

### Auth Provider System

- Implement `customGetProviders` Better Auth server plugin
- Return available providers (credential, Google, GitHub, Apple) based on env configuration
- Fix SSR login/register empty auth provider state
- Frontend defensive fallback: show email/password option when provider list is empty

### Test Coverage

- Implement 30 `.todo` unit tests
- Spec files (`tests/specs/`) update to match actual implementation decisions
- 3 discover/rsshub endpoints conditional integration tests (when `RSSHUB_API_URL` is set)

---

## Phase 5: Future (TBD)

| Item                         | Description                                                                                          |
| ---------------------------- | ---------------------------------------------------------------------------------------------------- |
| Push notifications           | FCM (Android), APNs (iOS), Web Push (VAPID) with server-side token management                        |
| Mobile app OTA updates       | Over-the-air update delivery for React Native mobile app                                             |
| Responsive web layout        | Mobile-optimized CSS for standalone web SPA                                                          |
| Third-party integrations     | Expand RSSHub integration, add more OAuth providers, webhook enrichment                              |
| Desktop phantom deps cleanup | Properly declare all ~80+ runtime dependencies in `apps/desktop/package.json`                        |
| Unify auth UI                | Replace SSR login pages with desktop web app's login components (eliminate dual auth UI maintenance) |

---

## Roadmap (Visual)

```
2026-06-24          2026-06-26          2026-06-27         Next                Later              Future
───●───────────────────●───────────────────●─────────────────○───────────────────○──────────────────○──
   │                   │                  │                  │                   │                  │
Phase 1             Phase 2          Phase 1.5          Phase 3            Phase 4           Phase 5
Backend API         Web Extraction   Feed Discovery    Docker Bundle      Hardening         Ecosystem
████████████████    ████████████     ████████████       ─ ─ ─ ─ ─ ─      ─ ─ ─ ─ ─ ─       ─ ─ ─ ─
72 endpoints         SPA extraction   RSS auto-parse     esbuild single     P0/P1 fixes       Push notifs
15 tables           platform abs.     fast-xml-parser    file bundle        Security audit    Mobile OTA
382 unit tests      Docker SSR       42 PASS 2 FAIL     50MB image         30 todo tests     Responsive
111 integ tests     routing split                       2s build           Spec update      3P integration
```

---

## Key Architectural Decisions

| Decision                                                             | Rationale                                                                                                                                                                             |
| -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **pg-boss over Redis** for job queue                                 | Single DB dependency; PostgreSQL job queue with retry/backoff built in; no Redis needed for queuing                                                                                   |
| **Local file storage over S3/R2**                                    | Simpler self-hosted deployment; no cloud vendor dependency; sufficient for avatars and chat attachments                                                                               |
| **esbuild bundle over pnpm install in Docker**                       | Eliminates monorepo coupling in Docker; 50MB vs 300MB image; 2s vs 60s build; no `shamefully-hoist` conflicts                                                                         |
| **Cookie-based auth (better-auth) over Bearer tokens**               | better-auth's default session management; CSRF protection built in; simpler client integration (no token storage logic)                                                               |
| **Mock-based unit tests (no real DB)**                               | Fast execution (no DB spin-up); reliable CI; covers business logic and route handlers; integration tests provide DB coverage                                                          |
| **Desktop-first with web extraction** rather than separate codebases | Single UI codebase; platform abstraction via `IN_ELECTRON`/`WEB_BUILD` constants and `.web.ts` file variants; Vite dead-code elimination removes platform-specific code at build time |
| **SSR for auth pages, SPA for app**                                  | Login/register need SSR for SEO and meta tags; app routes are pure SPA (no SEO needed behind auth); avoids heavy SSR for complex RSS reader UI                                        |
