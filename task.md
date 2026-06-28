# Folo 任務清單

> **最後更新: 2026-06-28T20:00:00**
> **關聯文件**: [rule.md](rule.md) | [memory.md](memory.md) | [plan.md](plan.md) | [handover.md](handover.md) | [file_index.md](file_index.md) | [unit_test.md](unit_test.md) | [maintenance_docs_guide.md](maintenance_docs_guide.md)

---

## 🔴 現在進行中 (ACTIVE)

- **Focus**: 37 uncommitted modified files ⏳ Pending commit, G-32 img-proxy ✅ COMPLETED, G-33 img-proxy refactoring ✅ COMPLETED, apps/server→apps/forage ✅ COMPLETED, image-referer IPC services ✅ COMPLETED, Migration 0001 conflict ⏳ Pending, Migration 0002 ⏳ Pending apply, P0-2 isarray ⏳ Pending
- **說明**: 37 uncommitted modified files 待 commit（apps/forage/, apps/ssr/, apps/desktop/, packages/, root configs）。G-32 img-proxy ✅ COMPLETED。G-33 img-proxy refactoring ✅ COMPLETED。apps/server→apps/forage ✅ COMPLETED。image-referer IPC services ✅ COMPLETED（Desktop IPC 服務已實作）。Migration 0001 conflict ⏳ Pending（兩個 0001\_\*.sql 檔案需合併）。Migration 0002 ⏳ Pending apply（feeds 4 欄位：checkedAt, ttl, etagHeader, lastModifiedHeader）。P0-2 isarray ⏳ Pending（workaround: pnpm install --filter forage）。（2026-06-28T20:00:00 更新）

---

## ✅ 已完成

### Feed Crawler Improvement Phase 1-3

- **Status**: ✅ COMPLETED
- **Log**: [execution-plan-crawler-improvements.md](docs/logs/2026-06-27/execution-plan-crawler-improvements.md)
- **Summary**: 3 phases, 5 tasks, 5 agents across 3 batches
- **Phase 1.1**: RSS Parser — added categories, language, media width/height, authorUrl extraction
- **Phase 1.2**: Entry Dedup — added `uniqueIndex("entries_feed_guid_unique")` + `onConflictDoNothing`, removed in-memory dedup
- **Phase 2.1**: Crawler Hardening — HTTP status check, singletonKey dedup, retry config, catch-block protection, error logging, entry cap (500), batch boss.insert
- **Phase 2.2**: Type Alignment — `AttachmentsModel.size_in_bytes` → `number | string`, removed unnecessary `Number()` conversion
- **Phase 3.1**: Conditional GET — feeds schema + 4 columns (checkedAt, ttl, etagHeader, lastModifiedHeader), 304 handling, ETag/If-Modified-Since headers
- **Files Modified**: `rss-parser.ts`, `feed-crawler.ts`, `entries.ts` schema, `feeds.ts` schema, `subscriptions.ts` route, `feeds.ts` route
- **Migrations**: Migration 0001 conflict ⏳ Pending（兩個 0001\_\*.sql 檔案需手動解決），Migration 0002 ⏳ Pending apply（feeds 4 欄位）
- **Tests**: 381 passed, 1 pre-existing failure (subscriptions mock ID), tsc clean

### P0-1: serialize-error 版本衝突

- **Status**: ✅ COMPLETED
- **Log**: [server-remaining-issues.md](docs/logs/2026-06-26/server-remaining-issues.md)
- **Files**: `package.json`, `.pnpm/settings.yaml`
- **Description**: Root `package.json` pins `serialize-error@2.1.0` → 升至 `13.0.1` 修復 ESM export 問題
- **Fix**: root `package.json` 已將 `serialize-error` 從 `2.1.0` 改為 `13.0.1`
- **Verification**: `pnpm install && cd apps/forage && pnpm dev` 正常啟動

### Feed Discovery API Implementation

- **Status**: ✅ COMPLETED
- **Log**: [feed-discovery-handover.md](docs/logs/2026-06-27/feed-discovery-handover.md)
- **Summary**: RSS Discovery 已實作完成，整合測試 42 PASS。下一步：處理 P0 阻塞性問題
- **New Files**: `apps/forage/src/lib/rss-parser.ts`
- **Modified Files**: `apps/forage/src/routes/feeds.ts` (GET / handler 加入 feed discovery)

### P3-7: XSS Prevention — querySelectorAll Type Casting

- **Status**: ✅ COMPLETED
- **Files**: `packages/readability/src/index.ts`
- **Description**: `querySelectorAll` returns `Element[]`，accessing `.href`/`.src` 需要 explicit type assertion
- **Fix**: 使用 `Array.from(nodes as ElementWithHref[])` / `Array.from(nodes as ElementWithSrc[])`
- **Verification**: TypeScript compiles without errors; no runtime type mismatches

### G-25: AISpline 3D Model → Icon Fallback

- **Status**: ✅ COMPLETED
- **Files**: `apps/desktop/layer/renderer/src/modules/ai-chat/components/3d-models/AISpline.ts`, `AISplineLoader.tsx`
- **Description**: AISpline 3D model loading was replaced with icon fallback to avoid loading failures
- **Fix**: Replaced 3D model lazy loading with inline icon (`i-mgc-folo-bot-original`)
- **Verification**: Component renders icon without errors

### G-26: AISplineLoader SPEObject Type + renderOnDemand + cleanup

- **Status**: ✅ COMPLETED
- **Files**: `apps/desktop/layer/renderer/src/modules/ai-chat/components/3d-models/AISplineLoader.tsx`
- **Description**: SPEObject type added, renderOnDemand pattern implemented, proper cleanup on unmount
- **Fix**: Type safety improved, lazy rendering, cleanup logic added
- **Verification**: TypeScript compiles without errors

### G-26: cmdn.tsx Clipboard Web Fallback

- **Status**: ✅ COMPLETED
- **Files**: `apps/desktop/layer/renderer/src/modules/panel/cmdn.tsx`
- **Description**: Added `navigator.clipboard.readText().catch(() => "")` web fallback when `ipcServices` is unavailable
- **Fix**: Clipboard functionality now works in browser environment without ipcServices dependency
- **Verification**: Copy/paste works in web renderer when Electron ipcServices unavailable

### Maintenance Docs Update (Prior Session)

- **Status**: ✅ COMPLETED (staged)
- **Files**: `rule.md`, `task.md`, `handover.md`, `memory.md`, `plan.md`, `file_index.md`, `unit_test.md`, `maintenance_docs_guide.md`
- **Description**: Maintenance documents updated from prior session
- **Verification**: All docs staged and ready for commit

### G-26: useEntryActions.tsx Simplification

- **Status**: ✅ COMPLETED
- **Files**: `apps/desktop/layer/renderer/src/hooks/biz/useEntryActions.tsx`
- **Description**: `fetchEntryReadabilityContent` no longer needs callback parameter
- **Fix**: Changed from `fetchEntryReadabilityContent(id, async () => { ... })` to `fetchEntryReadabilityContent(id)`
- **Verification**: TypeScript compiles without errors

### G-26: about.tsx IN_ELECTRON Conditional Label

- **Status**: ✅ COMPLETED
- **Files**: `apps/desktop/layer/renderer/src/modules/settings/tabs/about.tsx`
- **Description**: Label changed from static "Renderer" to `{IN_ELECTRON ? "Renderer" : "Web"}`
- **Fix**: Dynamic label reflects actual runtime environment
- **Verification**: Desktop shows "Renderer", web shows "Web"

### image-referer IPC Service (Desktop)

- **Status**: ✅ COMPLETED
- **Files**: `apps/desktop/layer/main/src/ipc/services/image-referer.ts`, `apps/desktop/layer/main/src/lib/image-referer-registry.ts`, `apps/desktop/layer/renderer/src/hooks/biz/useRegisterImageReferer.ts`
- **Description**: New IPC service for image referer handling in desktop app
- **Verification**: IPC service registered and functional

### G-31: Image Referer IPC Service (Desktop)

- **Status**: ✅ COMPLETED
- **Files**: `apps/desktop/layer/main/src/ipc/services/image-referer.ts`, `apps/desktop/layer/main/src/lib/image-referer-registry.ts`, `apps/desktop/layer/renderer/src/hooks/biz/useRegisterImageReferer.ts`
- **Description**: Desktop platform image referer registry service via IPC
- **Verification**: IPC service registered and functional

### test-endpoints.sh PATH→EP_PATH

- **Status**: ✅ COMPLETED
- **Files**: `scripts/forage/test-endpoints.sh`
- **Description**: Script 內部變數 `PATH` 與系統環境變數衝突，改用 `EP_PATH` 避免覆寫系統路徑
- **Fix**: commit 13be4748d 將所有 `PATH` 改為 `EP_PATH`
- **Verification**: Script 執行不再有路徑污染問題

### G-26: cmdn.tsx clipboard + useEntryActions + about.tsx + AISplineLoader + tar updates

- **Status**: ✅ COMPLETED
- **Files**: Multiple files across desktop and ssr
- **Description**: Desktop web platform fixes - clipboard fallback, hook simplification, conditional labels, icon fallback, and dependency updates
- **Verification**: TypeScript compiles without errors

### G-32: Self-Hosted Image Proxy URL Builder

- **Status**: ✅ COMPLETED
- **Files**: `packages/internal/utils/src/img-proxy.ts`, `apps/desktop/layer/renderer/src/lib/img-proxy.ts`
- **Description**: 新增多平台 image proxy URL 建構工具，支援 self-hosted image proxy
- **Verification**: img-proxy URL 建構功能正常運作

### G-33: img-proxy Refactoring Across Packages

- **Status**: ✅ COMPLETED
- **Files**: `packages/internal/utils/src/img-proxy.ts`, `apps/desktop/layer/renderer/src/lib/img-proxy.ts`
- **Description**: img-proxy 重構，統一跨 packages 的 image proxy 實作
- **Verification**: 跨 packages img-proxy 實作一致

### apps/server → apps/forage Rename

- **Status**: ✅ COMPLETED
- **Files**: `apps/forage/`（原 `apps/server/`）, `scripts/forage/`（原 `scripts/server/`）
- **Description**: 專案路徑重命名，server → forage
- **New Untracked Items**: `apps/forage/`, `apps/ssr/Dockerfile`, `docker-compose.yml`, `docker-compose-dev.yml`, `scripts/forage/`, `docs/logs/`, `scripts/build.sh`

---

## P0 — 阻塞性問題 (Blocking)

### P0-2: isarray@1.0.44 下架 — Workspace pnpm install 失敗

- **Severity**: P0 (Blocking)
- **Status**: ⏳ Pending（workaround: pnpm install --filter forage）
- **Log**: [server-remaining-issues.md](docs/logs/2026-06-26/server-remaining-issues.md)
- **Files**: `.pnpm/settings.yaml`, `apps/desktop/package.json`
- **Description**: `electron-devtools-installer@4.0.0` → `readable-stream@2.3.8` → `isarray@1.0.44`，此版本已被 npm 下架。全域 `pnpm install` 失敗
- **Workaround**: `pnpm install --filter forage`
- **Fix**: (A) `.pnpm/settings.yaml` override `isarray` 為 `1.0.0`，(B) 升級 `electron-devtools-installer`，(C) 從 desktop workspace 移除 `electron-devtools-installer`
- **Verification**: `pnpm install` 在 repo root 不報錯

### P0-3: SSR Login/Register Auth Providers 缺失

- **Severity**: P0 (Blocking — 使用者無法登入)
- **Status**: ✅ COMPLETED
- **Log**: [ssr-login-empty-auth-providers-handover.md](docs/logs/2026-06-26/ssr-login-empty-auth-providers-handover.md)
- **Files**: `apps/forage/src/auth/index.ts`, `apps/ssr/client/modules/login/index.tsx`, `apps/ssr/client/pages/(login)/register.tsx`
- **Description**: `/login` 和 `/register` 頁面無任何 auth buttons 顯示。Server `customGetProviders` plugin 已啟用，導致 `/better-auth/get-providers` 回傳 provider 清單。前端依賴 provider list 渲染按鈕
- **Frontend Fix**: ✅ `FALLBACK_PROVIDERS` 已加入 `apps/ssr/client/query/users.ts`；`login/index.tsx` 與 `register.tsx` 現在只有當 `icon64` 存在時才 render `<img>` tags
- **Server Fix**: ✅ `customGetProviders` plugin 已實作並啟用於 `auth/index.ts:132`，回傳 `credential` + OAuth providers
- **Verification**: `curl -i http://localhost:3000/better-auth/get-providers` 回 200 含 credential；瀏覽器開啟 `/login` 可見登入按鈕

### G-30: customGetProviders Plugin Enabled

- **Status**: ✅ COMPLETED
- **Files**: `apps/forage/src/auth/index.ts`
- **Description**: `customGetProviders` plugin 已啟用於 `auth/index.ts:132`，SSR auth 流程暢通
- **Verification**: Plugin 已啟用，auth providers 正常回傳

---

## P1 — Bugs (回傳 500)

### P1-1: POST /collections — FK violation on non-existent entryId

- **Severity**: P1 (500 Error)
- **Status**: ⏳ Pending
- **Log**: [server-remaining-issues.md](docs/logs/2026-06-26/server-remaining-issues.md)
- **Files**: `apps/forage/src/routes/collections.ts`, `scripts/forage/test-crud-2.sh`
- **Description**: `collections.ts:49` 直接 `db.insert().values({ entryId })` 無預先檢查 entry 是否存在。FK violation 被 error handler catch 回 500
- **Fix**: Insert 前 `db.select()` 檢查 entry 存在性，不存在回 404
- **Verification**: `scripts/forage/test-crud-2.sh` 的 collections 測試從 500 改為 404

### P1-2: POST /entries/stream — 空 ids 陣列回 500

- **Severity**: P1 (500 Error)
- **Status**: ⏳ Pending
- **Log**: [server-remaining-issues.md](docs/logs/2026-06-26/server-remaining-issues.md)
- **Files**: `apps/forage/src/routes/entries.ts`
- **Description**: `entries.ts:330` 呼叫 `inArray(entriesTable.id, ids)`，Drizzle ORM 對空陣列拋 `DrizzleError: inArray requires at least 1 value`
- **Fix**: DB query 前加 `if (ids.length === 0)` guard，回傳 empty NDJSON stream
- **Verification**: `scripts/forage/test-crud-2.sh` 的 stream 測試改 `{"ids":[]}` 並用 `check_no_5xx`

---

## P2 — 測試與文件缺口 (Test & Documentation Gaps)

### P2-1: 3 個 discover/rsshub 端點未測試

- **Severity**: P2
- **Status**: ⏳ Pending
- **Log**: [server-remaining-issues.md](docs/logs/2026-06-26/server-remaining-issues.md)
- **Files**: `scripts/forage/test-public.sh`
- **Description**: `GET /discover/rsshub`、`GET /discover/rsshub-route`、`GET /discover/rsshub-analytics` 依賴外部 `RSSHUB_API_URL` 環境變數，未配置則無法測試
- **Fix**: 在 `test-public.sh` 新增條件測試區塊，檢查 `RSSHUB_API_URL` 存在才測試，否則標記 SKIP
- **Verification**: `bash scripts/forage/test-endpoints.sh` 顯示 SKIP=3 (無 env) 或 PASS=3 (有 env)

### P2-2: 30 個 .todo 測試待實作

- **Severity**: P2
- **Status**: ⏳ Pending
- **Log**: [server-remaining-issues.md](docs/logs/2026-06-26/server-remaining-issues.md)
- **Files**: `apps/forage/tests/` 下多個 vitest 檔案
- **Description**: vitest mock tests 中有 30 個標記 `.todo` 的測試案例未實作
- **Fix**: 逐一實作各 `.todo` 測試
- **Verification**: `bash scripts/forage/run-unit-tests.sh` 顯示 412 PASS, 0 TODO

### P2-3: Spec 規格檔與實際實作不符

- **Severity**: P2
- **Status**: ⏳ Pending
- **Log**: [server-remaining-issues.md](docs/logs/2026-06-26/server-remaining-issues.md)
- **Files**: `apps/forage/tests/specs/`
- **Description**: `tests/specs/` 的規格檔與實際 endpoint 實作不匹配
- **Fix**: 逐一校對 spec 與實作，更新規格檔
- **Verification**: spec 檔案內容與 route handler 一致

### P2-4: Handover 文件 9 處不準確

- **Severity**: P2
- **Status**: ⏳ Pending
- **Log**: [server-remaining-issues.md](docs/logs/2026-06-26/server-remaining-issues.md)
- **Files**: `docs/logs/2026-06-26/server-dev-handover.md`
- **Description**: 端點數量、HTTP methods、路由檔案計數有 9 處與實際不符 (總端點 62→72, feeds 4→7, categories method 錯誤, entries 8→12 等)
- **Fix**: 重寫 Endpoint Test Matrix 區塊
- **Verification**: 每個 route file 的端點數量與 method 與實際程式碼一致

---

## P3 — 安全性與強化 (Security & Hardening)

### P3-1: Input validation — zod schema 加 max(N)

- **Severity**: P3 (Medium)
- **Status**: ⏳ Pending
- **Log**: [server-remaining-issues.md](docs/logs/2026-06-26/server-remaining-issues.md)
- **Files**: `apps/forage/src/routes/*.ts` (所有 route 的 zod schema)
- **Description**: 所有 `z.string()` 無長度上限，可傳超長字串消耗 DB 空間
- **Fix**: 每個 `z.string()` 加 `.max(N)` (依欄位語意設定合理上限)
- **Verification**: 傳送超長字串應回 400

### P3-2: Request body size limits

- **Severity**: P3 (Medium)
- **Status**: ⏳ Pending
- **Log**: [server-remaining-issues.md](docs/logs/2026-06-26/server-remaining-issues.md)
- **Files**: `apps/forage/src/routes/subscriptions.ts`, `apps/forage/src/routes/inboxes.ts`
- **Description**: OPML parse/import、inbox email/webhook 無 request body 大小限制，可觸發大 payload DoS
- **Fix**: 加入 Hono body size middleware 限制
- **Verification**: 傳送超大 body 應回 413

### P3-3: Timing-safe inbox secret comparison

- **Severity**: P3 (Low)
- **Status**: ⏳ Pending
- **Log**: [server-remaining-issues.md](docs/logs/2026-06-26/server-remaining-issues.md)
- **Files**: `apps/forage/src/routes/inboxes.ts`
- **Description**: Inbox secret 比對用 `===`，存在 timing attack 風險
- **Fix**: 改用 `crypto.timingSafeEqual()`
- **Verification**: Unit test 確認使用 timing-safe 比較

### P3-4: Magic-byte validation for uploads

- **Severity**: P3 (Low)
- **Status**: ⏳ Pending
- **Log**: [server-remaining-issues.md](docs/logs/2026-06-26/server-remaining-issues.md)
- **Files**: `apps/forage/src/routes/upload.ts`
- **Description**: Chat-attachment 上傳只依賴 content-type，可繞過上傳非圖檔
- **Fix**: 檢查前幾個 bytes 確認 magic number
- **Verification**: 上傳非圖檔 (如 .js 改名 .png) 應被拒絕

### P3-5: Feed subscription URL protocol validation

- **Severity**: P3 (Low)
- **Status**: ⏳ Pending
- **Log**: [server-remaining-issues.md](docs/logs/2026-06-26/server-remaining-issues.md)
- **Files**: `apps/forage/src/routes/subscriptions.ts`
- **Description**: 可訂閱 `file://` 或 `javascript:` URL
- **Fix**: Zod `.url()` + protocol whitelist (`http:`, `https:`)
- **Verification**: 傳送 `file:///etc/passwd` 應回 400

### P3-6: Rate limiting for batch/refresh endpoints

- **Severity**: P3 (Medium)
- **Status**: ⏳ Pending
- **Log**: [server-remaining-issues.md](docs/logs/2026-06-26/server-remaining-issues.md)
- **Files**: `apps/forage/src/routes/feeds.ts`, `apps/forage/src/routes/entries.ts`
- **Description**: Batch/refresh 端點無 rate limit，可被濫用
- **Fix**: 加入 Hono rate-limit middleware
- **Verification**: 短時間大量請求應回 429

---

## Future — 未來規劃

### F-1: Docker esbuild bundle

- **Severity**: Future
- **Status**: ⏳ Pending
- **Log**: [server-docker-bundle-handover.md](docs/logs/2026-06-26/server-docker-bundle-handover.md)
- **Files**: `apps/forage/esbuild.config.mjs`, `apps/forage/Dockerfile`, `apps/forage/package.json`
- **Description**: 用 esbuild 把 server 打成單檔 `server.bundle.js`，Docker 只需 `COPY + node`，不需 pnpm install。可將 build time 從 ~60s 降到 ~2s，image size 從 ~300MB 降到 ~50MB
- **Fix**: 建立 esbuild config → 測試 bundle → 重寫 Dockerfile → 更新 docker-compose.yml

### F-2: Push notifications (FCM/APNs/Web Push)

- **Severity**: Future
- **Status**: ⏳ Pending
- **Files**: `apps/forage/src/routes/messaging.ts`
- **Description**: Deferred messaging endpoints，需 server 端 VAPID 支援

### F-3: Responsive web layout

- **Severity**: Future
- **Status**: ⏳ Pending
- **Description**: 目前 web app 從 desktop renderer 匯出，沒有專門的 mobile layout

### F-4: Desktop phantom dependencies cleanup

- **Severity**: Future
- **Status**: ⏳ Pending
- **Files**: `apps/desktop/package.json`
- **Description**: ~80+ undeclared runtime dependencies，靠 hoisting 才能運作。長期應正確宣告
