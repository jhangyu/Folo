---
project: Folo
updated: 2026-06-28T20:00:00
type: knowledge_base
---

# Memory — Folo Knowledge Base

全域知識庫與避坑指南。記錄架構決策、踩坑紀錄 (Gotchas)、開發注意事項。**一旦發現新地雷或做出架構決策，強制必須記錄於此檔案。**

> 📋 **維護文檔更新 (2026-06-28)**: 8 份維護文檔已 staging 準備 commit：`file_index.md` / `handover.md` / `maintenance_docs_guide.md` / `memory.md` / `plan.md` / `rule.md` / `task.md` / `unit_test.md`

---

## Architecture Decisions

### AD-1: Job Queue — pg-boss

- PostgreSQL-based job queue，不需 Redis 或其他外部基礎設施
- 使用現有 Postgres 連線，singleton pattern 附 double-start guard
- 依賴 `serialize-error@^13.0.1` (ESM) — 見 [[G-1]]

### AD-2: Local File Storage

- `./data/uploads/` bind-mounted in Docker
- 無 S3/R2/MinIO，直接 local filesystem
- Static serving via `@hono/node-server/serve-static`
- Chat attachment MIME subtype sanitized to alphanumeric only (path-traversal fix)

### AD-3: Cookie-Based Auth

- better-auth uses `session_token` cookie，**非 Bearer token**
- Auth middleware resolves via `auth.api.getSession({ headers })`
- Curl testing must use cookie jars (`curl -c/-b`)，非 Authorization header
- CSRF protection via `trustedOrigins` — see [[G-10]]

### AD-4: Mock-Based Unit Tests

- Vitest tests fully mock DB via `vi.mock("../db")`
- 不需要真實 PostgreSQL
- Test setup in `apps/forage/tests/setup.ts`
- Mock structure: `returning()` 是 terminal（非 chainable），見 [[G-5]]

### AD-5: Platform Abstraction for Web

- `IN_ELECTRON`, `ELECTRON_BUILD`, `WEB_BUILD` constants — 35+ files use them
- `ipcServices?.` optional chaining at 25+ IPC call sites (safe `undefined` return in web)
- Platform-specific import plugin: `plugins/vite/specific-import.ts` auto-resolves `.web.ts` variants
- Two router files: `router.tsx` (Electron: HashRouter), `router.web.tsx` (Browser: BrowserRouter)
- Desktop renderer codebase is ~95% web-ready, only 4 files needed modification for web extraction

### AD-6: esbuild Docker Bundle (Future State)

- Replace `pnpm install` in Docker with single-file esbuild bundle
- All server deps are pure JS (no native addons except optional `pg-native`)
- Entry: `apps/forage/src/index.ts` → `dist/server.bundle.js`
- Expected: build time 60s→2s, image size 300MB→50MB
- Drizzle migrations must be handled separately from bundle

### AD-7: Composite Cursor Pagination

- Format: `publishedAt + id` as base64url-encoded cursor
- No offset-based pagination anywhere
- Used in entries timeline queries, streams, and read histories

### AD-8: PostgreSQL Port 5433

- 5432 occupied by `palimpsest-local-db` container
- All configs use port **5433**: docker-compose, `.env`, `DATABASE_URL`
- Docker container: `follow-postgres` on 5433

### AD-9: pnpm Configuration

- `shamefully-hoist=true`, `node-linker=hoisted` in `.npmrc`
- pnpm 10+ — `pnpm.overrides` in `package.json` is **ignored**; must use `.pnpm/settings.yaml`
- See [[G-1]], [[G-2]], [[G-3]]

### AD-10: Monorepo Structure

- `apps/desktop` — Electron app (main + renderer), also builds as web SPA
- `apps/forage` — Hono API server (72 endpoints, 16 route files)
- `apps/ssr` — Fastify SSR server (login/register + share pages + web SPA static serving)
- `packages/internal/*` — shared packages: shared, components, store, hooks, utils, database, models, constants
- `packages/readability` — Mozilla Readability fork

### AD-12: SSR Routing Split

- SSR 路由職責分割：`apps/ssr/src/router/global.ts` 處理 POSTHOG/SENTRY 環境變數注入與 Fastify static serve。POSTHOG/SENTRY 已停用，詳見 [[G-20]]
- SPA routes 從記憶體快取（`dist-external/web/index.html`）直接響應，不經 filesystem
- 此設計使 SSR server 可同時服務 SSR 頁面（login/register/share）與 client-side SPA

### AD-13: Apps/Server Renamed to Apps/Forage

- `apps/server/` → `apps/forage/`
- `scripts/server/` → `scripts/forage/`
- 此 rename 發生於 web extraction / Docker work 期間
- 所有 maintenance docs 中的路徑引用需同步更新

### AD-11: Feed Discovery (RSS Auto-Parse) + Feed Crawler Phase 1-3

- **Feed Discovery**: `GET /feeds?url=...` 當 DB 查無時，自動 fetch RSS URL 並解析 XML
  - Parser: `fast-xml-parser@5.9.3`（已存在於 `apps/forage/package.json`）
  - 支援 RSS 2.0 和 Atom 格式
  - Entry attachments 來源優先順序: `<media:content>` > `<media:thumbnail>` > `<enclosure>` > content `<img>` fallback
  - `media[0]` = attachment URL（與 production 行為一致）
  - 不存 DB，純粹回傳解析結果
  - Parser 實作: `apps/forage/src/lib/rss-parser.ts`
  - Status: ✅ Completed
- **Feed Crawler Phase 1-3**: All completed (2026-06-27)
  - Phase 1.1: RSS parser — categories, language, media w/h, authorUrl
  - Phase 1.2: Entry dedup — unique index + onConflictDoNothing
  - Phase 2.1: Crawler hardening — HTTP check, singletonKey, retry, catch protection, error logging, entry cap, batch insert
  - Phase 2.2: Type alignment — size_in_bytes → number | string
  - Phase 3.1: Conditional GET — feeds 4 columns (checkedAt, ttl, etagHeader, lastModifiedHeader), 304 handling, ETag/If-Modified-Since
  - See [[G-28]] for details

---

## Gotchas

### G-1: serialize-error Version Conflict

- **Symptom**: `SyntaxError: The requested module 'serialize-error' does not provide an export named 'serializeError'` — server 無法啟動
- **Root Cause**: Root `package.json` pins `serialize-error@2.1.0` (CJS, 無 named exports)。`shamefully-hoist=true` 導致 `pg-boss@12.22.0`（需要 `^13.0.1` ESM）吃到 hoisted 的 v2.1.0
- **Trigger**: 任何 `pnpm install` 會還原 `node_modules/serialize-error` 為 v2.1.0
- **Workaround**: `bash scripts/forage/setup-dev.sh` (手動替換 `node_modules/serialize-error` 為 v13.0.1 + 加入 `non-error` dependency)
- **Permanent Fix**: root `package.json` 已升級至 `serialize-error@13.0.1`（2026-06-27）
- **Files affected**: `package.json`, `node_modules/serialize-error/`, `scripts/forage/setup-dev.sh`
- **Why**: pnpm 10 dropped `package.json#pnpm.overrides`，必須用 `.pnpm/settings.yaml`
- **How to apply**: 已永久修復，無需每次 `pnpm install` 後跑 workaround
- **Status**: ✅ Completed（root package.json 已升級至 13.0.1）

### G-2: isarray@1.0.44 Yanked from npm

- **Symptom**: `ERR_PNPM_NO_MATCHING_VERSION No matching version found for isarray@1.0.44` — workspace-wide `pnpm install` 失敗
- **Root Cause**: `electron-devtools-installer@4.0.0` → `readable-stream@2.3.8` → `isarray@1.0.44`，此版本已從 npm registry 移除
- **Trigger**: 執行 `pnpm install`（不加 `--filter`）
- **Workaround**: `pnpm install --filter forage`
- **Permanent Fix**: 方案 A — `.pnpm/settings.yaml` override `isarray` 為 `1.0.0`；方案 B — 升級/移除 `electron-devtools-installer`
- **Files affected**: desktop workspace 的依賴鏈
- **Why**: Dependency chain in desktop workspace
- **How to apply**: 需要 workspace 全域 install 時用 `--filter`，或永久修復 override

### G-3: pnpm shamefully-hoist Phantom Dependencies

- **Symptom**: Docker build 中一個接一個 `Cannot find package` 錯誤
- **Root Cause**: Desktop 有 ~80+ undeclared runtime deps。本地 hoisting 模式下正常，Docker strict mode（無 `.npmrc`）失敗
- **Why**: pnpm strict mode 只允許已宣告的 dependencies
- **How to apply**: Dockerfile 必須 `COPY .npmrc`（啟用 hoisting），或逐步清理 desktop `package.json` 宣告所有依賴

### G-4: Drizzle inArray() Rejects Empty Arrays

- **Symptom**: `DrizzleError: inArray requires at least 1 value` → 500 error
- **Root Cause**: Drizzle ORM >=0.28 對空陣列做 validation
- **Trigger**: `POST /entries/stream` body `{"ids":[]}`
- **Files affected**: `apps/forage/src/routes/entries.ts:330` (stream handler)
- **Why**: Drizzle ORM >=0.28 validation
- **How to apply**: 在呼叫 `inArray()` 前加 `if (ids.length === 0)` guard，early return

### G-5: Mock's returning() is Terminal (Not Chainable)

- **Symptom**: `.returning().execute()` 在 vitest 中行為異常或報錯
- **Root Cause**: In vitest setup.ts, `returning()` returns `mockResolvedValue([])` — terminal mock，不可 chain
- **Why**: Mock implementation resolves immediately
- **How to apply**: 移除 `.execute()`，只用 `.returning()`；所有其他 chain methods 用 `mockReturnThis()`

### G-6: JavaScript Optional Chaining Semantics

- **Symptom**: Reviewer 爭議 `ipcServices?.dock.setDockBadge(count).then(cb)` 在 web 上是否 crash
- **Root Cause**: ECMAScript spec — `?.` short-circuits the **entire remaining chain**
  - `null?.foo.bar().then(cb)` → `undefined`（安全，`.then()` 不執行）
  - `(null?.foo).bar()` → **TypeError**（括號打斷 chain）
- **Why**: ECMAScript spec 定義 optional chaining short-circuits tail 整段
- **How to apply**: 不要把 optional chain 包在括號內；不確定時用 Node.js 實測驗證

### G-7: better-auth Drizzle Adapter Requires Explicit Schema

- **Symptom**: `BetterAuthError: The model "user" was not found in the schema object`
- **Root Cause**: `drizzleAdapter(db, { provider: "pg" })` without schema mapping — better-auth 無法 auto-detect table names
- **Files affected**: `apps/forage/src/auth/index.ts`
- **Why**: better-auth 無法 auto-detect table names
- **How to apply**: 必須提供 explicit schema:
  ```ts
  schema: {
    users: usersTable,
    sessions: sessionsTable,
    accounts: accountsTable,
    verifications: verificationsTable,
    twoFactor: twoFactorTable,
  }
  ```

### G-8: Docker .npmrc Requirement

- **Symptom**: `docker compose build` 在 pnpm install stage 失敗（phantom dependency errors）
- **Root Cause**: SSR Dockerfile 未 COPY `.npmrc`，pnpm 使用預設 isolated mode
- **Why**: shamefully-hoist 設定在 `.npmrc` 中
- **How to apply**: Dockerfile 的 COPY 行必須包含 `.npmrc`:
  ```dockerfile
  COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc turbo.json tsconfig.json ./
  ```

### G-9: Circular Import in Platform-Specific Plugin

- **Symptom**: `.web.ts` stub 造成 circular import → infinite loop or runtime error
- **Root Cause**: `.web.ts` variant re-exporting from original file — Vite plugin resolves `./native-menu` → `./native-menu.web.ts` → re-exports from `./native-menu` → 自己
- **Why**: Vite platform-specific import plugin 的 resolution chain
- **How to apply**: Inline type definitions in `.web.ts` stubs，不要從原始檔案 re-export 任何東西

### G-10: better-auth CSRF trustedOrigins

- **Symptom**: 從非預設 origin 的 web app（如 `http://localhost:2234`）發送 auth 請求被拒絕
- **Root Cause**: Default `trustedOrigins` 只含 `http://localhost:3000` 和 `https://app.folo.is`
- **Files affected**: `apps/forage/src/auth/config.ts`, `docker-compose.yml`
- **Why**: better-auth CSRF protection rejects cross-origin requests
- **How to apply**: 任何額外 frontend URL 必須加入 `AUTH_TRUSTED_ORIGINS` env var

### G-11: Database Migration Workflow

- **Symptom**: db.push 可能導致 data loss
- **Why**: db.push can cause data loss
- **How to apply**: 永遠使用 `pnpm db:generate` → `pnpm db:migrate`，禁止 `db.push`。First migration creates all tables from schema

### G-12: Auth Response Envelope

- **Symptom**: Tests fail with unexpected 401 response format
- **Root Cause**: 401 responses spec 是 `{ code: 401, message: "..." }`，非 `{ error: "Unauthorized", message: "..." }`
- **Files affected**: `apps/forage/src/middleware/error-handler.ts`, route files using requireAuth
- **Why**: API spec consistency
- **How to apply**: requireAuth middleware 返回 `{ code: 401, message: "Authentication required" }`

### G-13: pnpm.overrides Removed in pnpm 10

- **Symptom**: `pnpm.overrides` in `package.json` has no effect
- **Root Cause**: pnpm 10 將 overrides 移至 `.pnpm/settings.yaml`
- **Why**: pnpm 10 breaking change
- **How to apply**: 使用 `.pnpm/settings.yaml` 設定 overrides，不要在 `package.json` 中設定

### G-14: Rate Limiter on /better-auth/\*

- **Symptom**: 連續測試 auth endpoint 後收到 `429 Too Many Requests`
- **Root Cause**: Rate limiter: 20 req / 15 min on `/better-auth/*` routes
- **Why**: better-auth rate limiting protection
- **How to apply**: 測試完需等 15 分鐘或重啟 server 清除 rate limit state。`test-endpoints.sh` 使用單一 `COOKIE_JAR` 跨所有子腳本避免重複 auth

### G-15: SSR Auth Provider Gap (Login/Register Empty)

- **Symptom**: `/login` 和 `/register` 頁面可載入但沒有 sign-in/sign-up buttons
- **Root Cause**: Frontend auth client 期望 server 安裝 `customGetProviders` 插件，但 server 端未實作。SSR metadata 呼叫 `/better-auth/get-providers` 回 404，hydrate 為 `{}`
- **Files affected**: `apps/forage/src/auth/index.ts`, `packages/internal/shared/src/auth.ts`, `apps/ssr/client/modules/login/index.tsx`, `apps/ssr/client/pages/(login)/register.tsx`
- **Why**: Client-server plugin mismatch
- **How to apply**: 在 server auth config 加入 `customGetProviders` 插件實作，或前端加 fallback（當 provider list 為空時顯示 credential button）
- **Frontend Partial Fix**: ✅ `FALLBACK_PROVIDERS` 已加入（`apps/ssr/client/query/users.ts`）；`login/index.tsx` 與 `register.tsx` conditional img rendering 完成（`icon64 && <img>`）。Server 端 `customGetProviders` plugin 仍待實作。

### G-16: FK Violation on Non-Existent entryId in Collections

- **Symptom**: `POST /collections` with deleted entryId → 500
- **Root Cause**: `db.insert().values({ entryId })` 未預先檢查 entry 是否存在，FK constraint violation
- **Files affected**: `apps/forage/src/routes/collections.ts:39-58`
- **Why**: PostgreSQL FK violation → unhandled 500
- **How to apply**: Insert 前加 `db.select()` 檢查 entry 存在性，不存在回 404

### G-17: SSR Dynamic Chunk Assets in Docker

- **Symptom**: Browser shows dynamic chunk error, SSR pages fail to load
- **Root Cause**: SSR Dockerfile must build SSR artifacts inside Docker and ensure `dist-external` is present in the image
- **Files affected**: `apps/ssr/Dockerfile`
- **Why**: Dynamic import chunks need to be served as static assets
- **How to apply**: Dockerfile must include `pnpm build:ssr` step and COPY the output `dist-external/`

### G-18: Feed Discovery description Truncation

- **Symptom**: `GET /feeds?url=...` 回傳的 `description` 與 production 長度不同（~201 vs ~142 chars）
- **Root Cause**: RSS source 缺少 `<content:encoded>`，description 從完整內容截斷 200 chars；production 可能使用不同截斷策略
- **Files affected**: `apps/forage/src/lib/rss-parser.ts`
- **Why**: RSS feed 本身沒有 content:encoded 時的 fallback 行為差異
- **How to apply**: 若需要與 production 完全一致，需調整截斷邏輯或從 content 欄位取得完整內容

### G-19: Type Casting for querySelectorAll (XSS Prevention)

- **Symptom**: TypeScript error 或 Runtime type mismatch when iterating `querySelectorAll` results
- **Root Cause**: `querySelectorAll` returns `Element[]`，不是 `(Element & {href})[]` 或 `(Element & {src})[]`，需要 explicit type assertion。此型別問題與 [[G-18]] XSS 防護相關
- **Files affected**: `packages/readability/src/index.ts`
- **Why**: DOM API `querySelectorAll` returns generic `Element[]` — `href`/`src` properties not on base Element type。此為 [[G-18]] XSS 防護實作的一部分
- **How to apply**: 使用 `Array.from(nodes as ElementWithHref[])` 或 `Array.from(nodes as ElementWithSrc[])` 進行型別轉換
- **Status**: ✅ Completed

### G-20: SSR Router POSTHOG/SENTRY Disabled

- **Symptom**: SSR 環境中 POSTHOG 不追蹤、SENTRY 不上報錯誤
- **Root Cause**: `apps/ssr/src/router/global.ts` 中 `VITE_POSTHOG_KEY="disabled"`, `VITE_SENTRY_DSN=""`, `VITE_POSTHOG_HOST` 已注入；SPA routes 從記憶體快取的 `dist-external/web/index.html` 服務。詳見 [[AD-12]]
- **Files affected**: `apps/ssr/src/router/global.ts`
- **Why**: SSR server 作為 Fastify SSR proxy 時，關閉 client-side telemetry 避免汙染或隱私問題
- **How to apply**: 若需啟用追蹤，需在 SSR 建置時注入真實 key，或在 client SPA 建置時覆寫環境變數。實作細節見 [[AD-12]]

### G-21: test-endpoints.sh PATH Variable Naming Conflict

- **Symptom**: 測試腳本中使用 `PATH` 變數導致系統 PATH 環境變數被覆寫，造成 `curl`, `jq` 等指令無法找到
- **Root Cause**: Shell 指令使用大寫 `PATH` 作為自訂變數（指向 endpoint file path），與系統環境變數衝突
- **Files affected**: `scripts/forage/test-endpoints.sh`
- **Why**: Linux 系統的 `PATH` 環境變數用於命令搜尋路徑，被覆寫後導致基本指令失效
- **How to apply**: 將自訂變數改名為 `EP_PATH`（Endpoint PATH），避免與系統變數衝突
- **Status**: ✅ Completed (git commit 13be4748d)

### G-22: SSR Auth Frontend Graceful Degradation

- **Symptom**: Login/Register pages show no auth buttons when `/better-auth/get-providers` returns error or empty
- **Root Cause**: Client expects provider list from server, no fallback when unavailable
- **Files affected**: `apps/ssr/client/modules/login/index.tsx`, `apps/ssr/client/pages/(login)/register.tsx`, `apps/ssr/client/query/users.ts`, `apps/ssr/client/pages/(login)/login/metadata.ts`
- **Fix applied**: `FALLBACK_PROVIDERS` with credential provider, conditional img rendering when `icon64` exists, try/catch in metadata.ts
- **Note**: Server-side `customGetProviders` plugin still missing; this is frontend-only mitigation
- **Status**: ✅ COMPLETED（Frontend + Server — customGetProviders plugin enabled, see [[G-30]]）

### G-23: SSR Router SPA Routing with env Injection

- **Symptom**: SPA routes (non-SSR) served from `dist-external/web` fail to get runtime `VITE_API_URL`
- **Root Cause**: `sirv` serves `index.html` as static file, bypassing `globalRoute` handler that injects env vars
- **Files affected**: `apps/ssr/index.ts`, `apps/ssr/src/router/global.ts`
- **Fix applied**:
  - `SSR_ROUTE_PREFIXES` constant defines which routes use desktop web template (login, register, share, timeline)
  - `getDesktopWebTemplate()` in-memory caching — template loaded once, cached for all subsequent requests
  - Custom `sirv` wrapper for SPA routes: skips `/` and `/index.html`, delegates to `globalRoute` for env injection
  - `VITE_EXTERNAL_API_URL` env var allows runtime override of API URL (for external deployment)
- **Status**: ✅ Completed

### G-24: Conditional Img Rendering for Missing Icons

- **Symptom**: Auth button renders with broken image when `provider.icon64` is empty string
- **Root Cause**: `img src={}` renders as relative URL, causing 404
- **Files affected**: `apps/ssr/client/modules/login/index.tsx`, `apps/ssr/client/pages/(login)/register.tsx`
- **Fix applied**: Conditional render `{icon64 && <img src={icon64} />}`
- **Note**: `FALLBACK_PROVIDERS` uses empty string `icon64`, so conditional rendering handles this
- **Status**: ✅ Completed

### G-25: AISpline 3D Model Replaced with Icon

- **Symptom**: AISpline 3D model caused build/runtime issues in web platform
- **Root Cause**: AISplineLoader had dependency issues preventing web extraction
- **Files affected**: `apps/desktop/layer/renderer/src/modules/ai-chat/components/3d-models/AISpline.ts`, `AISplineLoader.tsx`
- **Fix applied**: AISpline component replaced with simple icon (`i-mgc-folo-bot-original`), AISplineLoader removed
- **Why**: 3D model dependencies incompatible with web build target
- **How to apply**: 若需恢復 3D 模型，需解決 web platform 兼容性問題
- **Status**: ✅ COMPLETED（icon fallback）

### G-26: cmdn.tsx / useEntryActions / about.tsx Web Platform Fixes

- **Symptom**: Clipboard API, native IPC calls, and platform-specific features causing issues in web platform
- **Root Cause**: cmdn.tsx used `window.navigator.clipboard` without web fallback; useEntryActions had IPC dependencies; about.tsx referenced platform-specific features
- **Files affected**: `apps/desktop/layer/renderer/src/modules/panel/cmdn.tsx`, `apps/desktop/layer/renderer/src/hooks/biz/useEntryActions.tsx`, `apps/desktop/layer/renderer/src/modules/settings/tabs/about.tsx`
- **Fix applied**: All three files updated with web-compatible implementations
  - cmdn.tsx: `navigator.clipboard.readText().catch(() => "")` fallback when `ipcServices` unavailable
  - useEntryActions.tsx: `fetchEntryReadabilityContent(id)` no longer needs callback parameter
  - about.tsx: `{IN_ELECTRON ? "Renderer" : "Web"}` dynamic label
- **Status**: ✅ COMPLETED

### G-27: Feed Crawler Migration 0001 Filename Conflict

- **Symptom**: Two migration files with 0001 prefix — `0001_condemned_the_enforcers.sql` and `0001_settings_per_tab_timestamps.sql`
- **Root Cause**: Migration filename collision during generation
- **Files affected**: `apps/forage/drizzle/`
- **How to apply**: Need to merge or regenerate migrations before applying
- **Status**: ⏳ Pending

### G-28: Feed Crawler Phase 1-3 Improvements

- **Summary**: RSS parser categories/language/media extraction, entry dedup with uniqueIndex, crawler hardening, type alignment, conditional GET
- **RSS Parser**: Added categories, language, media width/height, authorUrl extraction from RSS feeds
- **Entry Dedup**: Added `uniqueIndex("entries_feed_guid_unique")` + `onConflictDoNothing`, removed in-memory dedup
- **Crawler Hardening**: HTTP status check, singletonKey dedup, retry config, catch-block protection, error logging, entry cap (500), batch boss.insert
- **Type Alignment**: `AttachmentsModel.size_in_bytes` → `number | string`, removed unnecessary `Number()` conversion
- **Conditional GET**: Added 4 columns to feeds table (checkedAt, ttl, etagHeader, lastModifiedHeader), 304 handling, ETag/If-Modified-Since headers
- **Files affected**: `apps/forage/src/lib/rss-parser.ts`, `apps/forage/src/lib/feed-crawler.ts`, `apps/forage/src/routes/feeds.ts`, `apps/forage/src/routes/subscriptions.ts`, schema files
- **Migrations**: Pending — `pnpm db:generate` → `pnpm db:migrate` needed (entries unique index + subscriptions unique + feeds 4 columns)
- **Tests**: 381 passed, 1 pre-existing failure (subscriptions mock ID), tsc clean
- **Status**: ✅ Completed (migrations pending apply)

### G-29: Test-endpoints.sh PATH Variable Rename

- **Symptom**: Script internal `PATH` variable conflicts with system PATH env var
- **Root Cause**: Using `PATH` as custom variable name (endpoint file path) overwrites system PATH, causing `curl`, `jq` etc. to fail
- **Files affected**: `scripts/forage/test-endpoints.sh`
- **Fix applied**: Renamed `PATH` to `EP_PATH` throughout the script
- **Status**: ✅ Completed (git commit 13be4748d)

### G-30: SSR Auth customGetProviders Plugin Enabled

- **Symptom**: SSR login/register pages rely on `FALLBACK_PROVIDERS` frontend workaround
- **Root Cause**: Server-side `customGetProviders` plugin needed to be implemented and enabled in auth config
- **Files affected**: `apps/forage/src/auth/index.ts`
- **Fix applied**: Plugin implementation created and enabled at auth/index.ts:132
- **Status**: ✅ COMPLETED — customGetProviders plugin enabled at auth/index.ts:132

### G-32: Self-Hosted Image Proxy URL Builder

- **Feature**: New `getSelfHostedProxyUrl()` utility for desktop web platform image proxy
- **Files affected**:
  - `packages/internal/utils/src/img-proxy.ts` — new `getSelfHostedProxyUrl()` function
  - `apps/desktop/layer/renderer/src/lib/img-proxy.ts` — `proxyImageUrlIfNeeded()` wrapper
- **Note**: Part of desktop image referer system; untracked in git
- **Status**: ✅ COMPLETED

### G-31: Image Referer IPC Service (Desktop)

- **Feature**: Desktop platform image referer registry service
- **Files affected**:
  - `apps/desktop/layer/main/src/ipc/services/image-referer.ts` — IPC service implementation
  - `apps/desktop/layer/main/src/lib/image-referer-registry.ts` — Image referer registry
  - `apps/desktop/layer/renderer/src/hooks/biz/useRegisterImageReferer.ts` — React hook for registration
- **Note**: Untracked in git; part of desktop-specific feature set
- **Status**: ✅ COMPLETED

### G-33: img-proxy Refactoring Across Packages

- **Symptom**: Image proxy logic scattered across packages needs consolidation
- **Files**:
  - `packages/internal/utils/src/img-proxy.ts` — `getSelfHostedProxyUrl()` utility
  - `apps/desktop/layer/renderer/src/lib/img-proxy.ts` — `proxyImageUrlIfNeeded()` wrapper
- **Note**: Consolidate image proxy logic across packages; part of desktop image referer system
- **Status**: ✅ COMPLETED

### G-34: proxyImageUrl Action in MarkdownRenderActions

- **Feature**: `proxyImageUrl(src: string)` action added to `MarkdownRenderActions` interface
- **Files**:
  - `apps/desktop/layer/renderer/src/modules/renderer/html.tsx` — `proxyImageUrl` action implementation
  - `apps/desktop/layer/renderer/src/modules/renderer/markdown.tsx` — `proxyImageUrl` action implementation
  - `apps/desktop/layer/renderer/src/components/ui/markdown/types.ts` — action interface
- **Behavior**: On WEB_BUILD, matches image URL against `imageRefererMatches` patterns and returns self-hosted proxy URL with referer
- **How to apply**: Renderers (HTML/markdown) call `useRegisterImageReferer(entryId, feedId)` to register referer; `proxyImageUrl()` uses entry URL or feed siteUrl as referer fallback
- **Status**: ✅ COMPLETED

### G-35: ArticleLayout CSS Inline Refactor

- **Symptom**: `readableContentMaxWidthClassName` constant removed, replaced with inline Tailwind
- **Files**: `apps/desktop/layer/renderer/src/modules/entry-content/components/layouts/ArticleLayout.tsx`
- **Change**: `className={cn(readableContentMaxWidthClassName, "mx-auto mt-1 px-4")}` → `className={cn("max-w-[clamp(45ch,70vw,90%)] print:max-w-[calc(100vw-2rem)]", "mx-auto mt-1 px-4")}`
- **Why**: CSS constant was tied to platform-specific constants; inline `clamp()` provides responsive width without import
- **Status**: ✅ COMPLETED

### G-36: Bootstrap Image Referer Header Injection

- **Feature**: Desktop main process intercepts image requests and injects Referer/Origin headers from registered referers
- **Files**: `apps/desktop/layer/main/src/manager/bootstrap.ts`
- **Behavior**: `webContents.session.webRequest.onBeforeSendHeaders` callback calls `getImageReferer(details.url)` and injects matching Referer; Origin header set from parsed referer origin
- **Note**: Part of desktop image referer system; complements `proxyImageUrl()` renderer action
- **Status**: ✅ COMPLETED

---

## Development Best Practices

1. **Always guard empty arrays before `inArray()`** — see [[G-4]]
2. **Always include `.npmrc` in Docker COPY** — see [[G-8]]
3. **Never chain `.execute()` after `.returning()` in mocked tests** — see [[G-5]]
4. **Use `setup-dev.sh` after every `pnpm install`** to fix serialize-error — see [[G-1]]
5. **Use `pnpm install --filter forage`** when isarray issue present — see [[G-2]]
6. **Run `test-endpoints.sh` for integration tests, `vitest run` for unit tests**
7. **Cookie jar pattern for curl: sign-in → save cookies → reuse for authenticated requests** — see [[AD-3]]
8. **Rate limiter: 20 req/15 min on `/better-auth/*`** — wait or restart server between test runs — see [[G-14]]
9. **When adding new schema tables: `pnpm db:generate` → `pnpm db:migrate`** — never db.push — see [[G-11]]
10. **Write `.web.ts` stubs as no-op implementations with inline types, not re-exports** — see [[G-9]]
11. **Add explicit schema when using better-auth drizzle adapter** — see [[G-7]]
12. **Add frontend URLs to `AUTH_TRUSTED_ORIGINS`** — see [[G-10]]
13. **Use 401 envelope `{ code: 401, message: "..." }`** — see [[G-12]]
14. **Test optional chaining behavior in Node.js if unsure** — see [[G-6]]
15. **Use `.pnpm/settings.yaml` for overrides in pnpm 10+** — see [[G-13]]
16. **自訂 shell 變數避免使用 `PATH`，用 `EP_PATH` 取代** — see [[G-21]]/[[G-29]]
17. **SSR auth: render `<img>` only when `icon64` is truthy** — see [[G-22]], [[G-24]]
18. **SSR SPA routes need custom sirv wrapper for env injection** — see [[G-23]]
19. **Web platform: avoid 3D model dependencies (use icon fallback)** — see [[G-25]]
20. **Clipboard/native IPC in web modules: always provide web fallback** — see [[G-26]]
21. **Platform-Service: Use platform-service.ts abstraction for desktop→web extraction** — see [[G-33]]
22. **Feed crawler migrations: 避免 0001 前綴衝突，migration filename 需唯一** — see [[G-27]]
23. **Feed Crawler Phase 1-3: migrations pending apply** — run `pnpm db:generate && pnpm db:migrate` — see [[G-28]]
24. **SSR auth: customGetProviders plugin enabled in auth/index.ts** — see [[G-30]] ✅
25. **apps/server → apps/forage rename — update all paths in maintenance docs** — see [[AD-13]]
26. **Desktop image referer registry: use `useRegisterImageReferer` hook for proper image loading** — see [[G-31]]
27. **proxyImageUrl in renderer: use `useRegisterImageReferer` + `proxyImageUrl` action for image referer** — see [[G-34]]
28. **ArticleLayout CSS: use inline `clamp()` Tailwind instead of `readableContentMaxWidthClassName`** — see [[G-35]]
29. **Bootstrap image referer: `getImageReferer()` registered per-URL in main process** — see [[G-36]]

---

## Test Script Architecture

```
scripts/forage/
├── setup-dev.sh           # 一次性環境設定 (.env, Docker, migrations, serialize-error fix)
├── test-endpoints.sh      # 整合測試 orchestrator (shared auth session via COOKIE_JAR)
├── test-lib.sh            # 共用函式庫
├── test-public.sh         # 公開端點 (7 tests)
├── test-auth.sh           # 認證流程 (10 tests)
├── test-crud-1.sh         # feeds/subs/categories/lists (51 tests)
├── test-crud-2.sh         # entries/reads/collections/actions (43 tests)
└── run-unit-tests.sh      # vitest mock tests (~382 pass, mock-based, no real DB)
```

- `test-endpoints.sh` 做一次 `auth_setup` 後 export `COOKIE_JAR` 給所有子腳本，避免 repeated sign-up/sign-in 觸發 rate limit
- Unit tests: 16 files passed, 2 skipped (analytics, rsshub), 30 todo tests remaining
- 72 total API endpoints across 16 route files

---

## Environment Quick Reference

| Var                        | Value                                                       | Purpose                        |
| -------------------------- | ----------------------------------------------------------- | ------------------------------ |
| DATABASE_URL               | `postgresql://follow:follow_dev_2026@localhost:5433/follow` | PostgreSQL (port 5433)         |
| REDIS_URL                  | `redis://:follow_redis_dev@localhost:6379`                  | Redis                          |
| REDIS_PASSWORD             | `follow_redis_dev`                                          | Redis auth                     |
| PORT                       | `3000`                                                      | Server port                    |
| NODE_ENV                   | `development`                                               | Runtime environment            |
| AUTH_SECRET                | (generated)                                                 | better-auth signing key        |
| AUTH_TRUSTED_ORIGINS       | `http://localhost:3000,http://localhost:2234`               | CSRF trusted origins           |
| CORS_ORIGIN                | `http://localhost:5173`                                     | CORS allowed origin            |
| DB_POOL_MAX                | `20`                                                        | PG connection pool size        |
| REQUIRE_EMAIL_VERIFICATION | `false`                                                     | Skip email verification in dev |
| RESEND_API_KEY             | (optional)                                                  | Email delivery                 |
| RSSHUB_API_URL             | (optional)                                                  | RSSHub proxy                   |
| BETTER_AUTH_URL            | `http://localhost:3000`                                     | Suppresses base URL warning    |

### Docker Services

| Service    | Image                | Port     | Container Name    |
| ---------- | -------------------- | -------- | ----------------- |
| PostgreSQL | `postgres:15-alpine` | **5433** | `follow-postgres` |
| Redis      | `redis:7-alpine`     | 6379     | `follow-redis`    |
| API Server | Hono (pnpm dev)      | 3000     | —                 |
| SSR/Web    | Fastify              | 2234     | `folo`            |

### Quick Commands

```bash
# Dev setup (first time + after pnpm install)
bash scripts/forage/setup-dev.sh

# Start server
cd apps/forage && pnpm dev

# Integration tests
bash scripts/forage/test-endpoints.sh

# Unit tests
bash scripts/forage/run-unit-tests.sh

# DB: generate migration
cd apps/forage && pnpm db:generate

# DB: apply migration
cd apps/forage && pnpm db:migrate

# DB: direct connect
docker exec -it follow-postgres psql -U follow -d follow

# DB: reset
docker compose down -v && rm -rf data/postgresql
docker compose up -d postgres redis
cd apps/forage && pnpm db:generate && pnpm db:migrate
```

---

## 待修復項目 (P0/P1)

| Priority | Issue                                                   | Status                                                                                               |
| -------- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| P0       | serialize-error version conflict (G-1)                  | ✅ COMPLETED（root package.json 已升級至 13.0.1）                                                    |
| P0       | isarray@1.0.44 yanked (G-2)                             | ⏳ Pending（workaround 存在：`pnpm install --filter forage`）                                        |
| P1       | `POST /collections` FK guard (G-16)                     | ⏳ Pending                                                                                           |
| P1       | `POST /entries/stream` empty array guard (G-4)          | ⏳ Pending                                                                                           |
| P1       | SSR login/register empty auth providers (G-15)          | ✅ COMPLETED（Frontend ✅ + Server ✅ — customGetProviders plugin 已啟用於 auth/index.ts:132, G-30） |
| P2       | test-endpoints.sh PATH→EP_PATH rename (G-21)            | ✅ Completed (git commit 13be4748d）                                                                 |
| P2       | SSR auth frontend graceful degradation (G-22)           | ✅ COMPLETED（see G-30）                                                                             |
| P2       | Conditional img rendering for missing icons (G-24)      | ✅ Completed                                                                                         |
| P2       | AISpline 3D model → icon fallback (G-25)                | ✅ Completed                                                                                         |
| P3       | XSS Prevention — querySelectorAll Type Casting (G-19)   | ✅ COMPLETED                                                                                         |
| P3       | cmdn.tsx / useEntryActions / about.tsx web fixes (G-26) | ✅ COMPLETED                                                                                         |
| P1       | Feed Crawler Migration 0001 Filename Conflict (G-27)    | ⏳ Pending（two 0001 migration files exist）                                                         |
| P1       | Feed Crawler Phase 1-3 Improvements (G-28)              | ✅ Completed (migrations pending apply)                                                              |
| P2       | test-endpoints.sh PATH→EP_PATH rename (G-29)            | ✅ Completed (git commit 13be4748d)                                                                  |
| P1       | G-31: Image Referer IPC Service (Desktop)               | ✅ COMPLETED                                                                                         |
| P1       | G-32: Self-Hosted Image Proxy URL Builder               | ✅ COMPLETED                                                                                         |
| P1       | G-33: img-proxy Refactoring Across Packages             | ✅ COMPLETED                                                                                         |
| P2       | G-34: proxyImageUrl MarkdownRenderActions               | ✅ COMPLETED                                                                                         |
| P2       | G-35: ArticleLayout CSS Inline Refactor                 | ✅ COMPLETED                                                                                         |
| P2       | G-36: Bootstrap Image Referer Header Injection          | ✅ COMPLETED                                                                                         |

## Deferred Items (P2/P3)

- Input validation: string max lengths, array bounds, date validation
- Rate limiting for batch/refresh endpoints
- Request body size limits for OPML/inbox endpoints
- Magic-byte validation for chat attachments
- Timing-safe inbox secret comparison
- Feed subscription URL protocol validation
- 30 `.todo` tests to implement
- Spec files update to match implementation
- `isCollection` parameter handling in POST /entries
- Desktop phantom dependencies cleanup (~80+ undeclared)
