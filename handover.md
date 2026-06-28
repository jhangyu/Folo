---
date: "2026-06-28"
updated: "2026-06-28"
status: active
previous_handover: "docs/logs/2026-06-26/server-remaining-issues.md"
---

# 短期交接摘要 (Handover)

## 近期完成工作

| 日期       | 項目                                                                            | 狀態      |
| ---------- | ------------------------------------------------------------------------------- | --------- |
| 2026-06-24 | Backend API 需求分析與規劃                                                      | completed |
| 2026-06-25 | Round 3-5: 16 個 route 檔案, 72 個 API endpoints 實作完成                       | completed |
| 2026-06-26 | Integration tests: 111 PASS, 0 FAIL                                             | completed |
| 2026-06-26 | Unit tests: 382 PASS, 30 TODO (vitest mock-based)                               | completed |
| 2026-06-26 | Docker Compose: postgres+redis+server+web all running                           | completed |
| 2026-06-26 | SSR Docker: 修復 dist-external chunk loading, 加入 .npmrc, phantom deps         | completed |
| 2026-06-26 | Web extraction: Desktop renderer 建置為 standalone web SPA, 透過 SSR 提供       | completed |
| 2026-06-27 | Feed Discovery API                                                              | completed |
| 2026-06-27 | XSS Prevention (packages/readability)                                           | completed |
| 2026-06-27 | test-endpoints.sh PATH→EP_PATH                                                  | completed |
| 2026-06-27 | AISpline 3D model → icon fallback (G-25)                                        | completed |
| 2026-06-27 | Feed Crawler Improvement Phase 1-3 (5 tasks, 3 batches)                         | completed |
| 2026-06-28 | P0-3 SSR auth: FALLBACK_PROVIDERS + conditional img + customGetProviders plugin | completed |

---

## 當前中斷點

### 2026-06-28T20:00:00 Checkpoint（Maintenance Update）

- **37 uncommitted modified files**: still pending commit across apps/forage/, apps/ssr/, apps/ssr/, apps/desktop/, packages/, root configs
- **Completed items**: G-32 img-proxy ✅, G-33 img-proxy refactoring ✅, apps/server → apps/forage rename ✅, image-referer IPC services ✅
- **Next steps**: Commit all changes, resolve Migration 0001 conflict, apply Migration 0002

### 2026-06-28T19:00:00 Checkpoint（Maintenance Update）

- **37 uncommitted modified files**: still pending commit across apps/forage/, apps/ssr/, apps/desktop/, packages/, root configs
- **apps/forage untracked files**: new files still not added to git
- **Completed items**: G-32 img-proxy refactoring ✅, G-33 img-proxy consolidation ✅, apps/server → apps/forage rename ✅
- **Next steps**: Commit all changes, resolve Migration 0001 conflict, apply Migration 0002

### 2026-06-28T18:30:00 Checkpoint（Maintenance Update）

- **Maintenance docs**: ✅ task.md, handover.md, memory.md, file_index.md updated (2026-06-28T18:30:00)
- **Staged files**: 8 maintenance docs still staged
- **37 uncommitted modified files**: still pending commit across apps/forage/, apps/ssr/, apps/desktop/, packages/, root configs
- **Next steps**: Commit all changes, resolve Migration 0001 conflict, apply Migration 0002

### 2026-06-28T16:30:00 Checkpoint

- **1 commit ahead of origin/dev**: commit 13be4748d (test-endpoints.sh PATH→EP_PATH)
- **Staged files**: ⚠️ 8 maintenance docs staged (rule.md, task.md, handover.md, memory.md, plan.md, file_index.md, unit_test.md, maintenance_docs_guide.md)
- **Uncommitted modifications**: ⚠️ 37 uncommitted modified files across apps/forage/, apps/ssr/, apps/desktop/, packages/, root configs
- **New untracked items**: `apps/forage/`, `apps/ssr/Dockerfile`, `docker-compose.yml`, `docker-compose-dev.yml`, `scripts/forage/`, `docs/logs/`, `scripts/build.sh`
- **Migration 0001**: ⚠️ conflict unresolved（兩個同名 migration 檔案未合併）
- **Migration 0002**: ⏳ pending apply（feeds 4 columns: `checkedAt`, `ttl`, `etagHeader`, `lastModifiedHeader`）
- **G-32 img-proxy refactoring**: ✅ COMPLETED
- **G-33 img-proxy consolidation**: ✅ COMPLETED
- **G-30, G-31**: ✅ COMPLETED（from last session）
- **Rename**: `apps/server` → `apps/forage`, `scripts/server` → `scripts/forage`

### 2026-06-28T16:45:00 Checkpoint（Maintenance Update）

- **Maintenance docs**: ✅ task.md updated (2026-06-28T16:45:00)
- **Staged files**: 8 maintenance docs still staged
- **37 uncommitted modified files**: still pending commit across apps/forage/, apps/ssr/, apps/desktop/, packages/, root configs
- **Next steps**: Commit all changes, resolve Migration 0001 conflict, apply Migration 0002

### 2026-06-28T15:00:00 Checkpoint

- **1 commit ahead of origin/dev**: commit 13be4748d (test-endpoints.sh PATH→EP_PATH)
- **Uncommitted modifications**: ⚠️ 37 uncommitted modified files across apps/forage/, apps/ssr/, apps/desktop/, packages/, root configs
- **Staged files**: ⚠️ 8 maintenance docs staged (rule.md, task.md, handover.md, memory.md, plan.md, file_index.md, unit_test.md, maintenance_docs_guide.md)
- **Migration 0001**: ⚠️ conflict unresolved（兩個同名 migration 檔案未合併）
- **Migration 0002**: ⏳ pending apply（feeds 4 columns: `checkedAt`, `ttl`, `etagHeader`, `lastModifiedHeader`）
- **P0-3 SSR auth**: ✅ COMPLETED
- **G-30 customGetProviders plugin**: ✅ COMPLETED
- **G-31 Image Referer IPC Service**: ✅ COMPLETED
- **Platform-Service/Native-Menu**: ⏳ IN PROGRESS（files created, integration pending）

### 已完成（本輪更新）

> 以下為本輪維護文件更新前的歷史記錄，2026-06-27 以前完成的工作已移至歷史。

| 日期       | 項目                                                                            | 狀態                            |
| ---------- | ------------------------------------------------------------------------------- | ------------------------------- |
| 2026-06-28 | Maintenance docs update                                                         | ✅ COMPLETED                    |
| 2026-06-28 | G-25 AISpline 3D model → icon fallback                                          | ✅ COMPLETED                    |
| 2026-06-28 | G-26 cmdn.tsx clipboard + useEntryActions + about.tsx + AISplineLoader + tar    | ✅ COMPLETED                    |
| 2026-06-28 | Feed Crawler Phase 1-3 (5 tasks, 3 batches)                                     | ✅ COMPLETED                    |
| 2026-06-28 | P0-1 serialize-error                                                            | ✅ COMPLETED                    |
| 2026-06-28 | P0-3 SSR auth: FALLBACK_PROVIDERS + conditional img + customGetProviders plugin | ✅ COMPLETED                    |
| 2026-06-28 | XSS Prevention (packages/readability)                                           | ✅ COMPLETED                    |
| 2026-06-28 | Feed Discovery API                                                              | ✅ COMPLETED                    |
| 2026-06-28 | G-30 customGetProviders plugin                                                  | ✅ ENABLED                      |
| 2026-06-28 | image-referer IPC service (desktop)                                             | ✅ COMPLETED                    |
| 2026-06-28 | G-31 Image Referer IPC Service (Desktop)                                        | ✅ COMPLETED                    |
| 2026-06-28 | G-32 img-proxy Self-Hosted URL Builder                                          | ✅ COMPLETED                    |
| 2026-06-28 | G-33 img-proxy Refactoring Across Packages                                      | ✅ COMPLETED                    |
| 2026-06-28 | test-endpoints.sh PATH→EP_PATH                                                  | ✅ COMPLETED (commit 13be4748d) |
| 2026-06-28 | cmdn.tsx clipboard + useEntryActions + about.tsx web platform fixes (G-26)      | ✅ COMPLETED                    |

---

## 近期 Commits

| Commit      | 說明                                                            |
| ----------- | --------------------------------------------------------------- |
| `13be4748d` | fix(test): rename PATH variable to EP_PATH in test-endpoints.sh |
| `54447e6f`  | build(deps): bump actions/cache from 5 to 6 (#5034)             |
| `c782efa6`  | fix(landing): bundle legal markdown content                     |
| `cbe4e0673` | Merge pull request #5031 from RSSNext/main                      |
| `39857c695` | Merge pull request #5029 from RSSNext/release/desktop/1.10.0    |

## 新追蹤檔案（相較於 main branch）

### UNTRACKED（尚未加入 git）

| 檔案/目錄                | 說明                                                                                       |
| ------------------------ | ------------------------------------------------------------------------------------------ |
| `apps/forage/`           | Hono API server，72 endpoints，16 個 route 檔案 — ⚠️ MODIFIED, UNTRACKED（新檔案陸續新增） |
| `apps/ssr/Dockerfile`    | SSR Web Docker 映像構建腳本 — ⚠️ UNTRACKED                                                 |
| `apps/ssr/`              | SSR 專案（修改未 commit）— ⚠️ MODIFIED, UNTRACKED                                          |
| `data/`                  | Docker bind mounts 目錄（postgresql, redis, uploads）— ⚠️ UNTRACKED                        |
| `docker-compose-dev.yml` | 開發環境 Docker Compose 配置 — ⚠️ UNTRACKED                                                |
| `docker-compose.yml`     | 生產環境 Docker Compose 配置 — ⚠️ UNTRACKED                                                |
| `docs/logs/`             | 日誌文件目錄 — ⚠️ UNTRACKED                                                                |
| `scripts/build.sh`       | 統一建置腳本 — ⚠️ UNTRACKED                                                                |
| `scripts/forage/`        | 測試腳本目錄（setup-dev.sh, test-\*.sh, run-unit-tests.sh）— ⚠️ UNTRACKED                  |
| `.claude/`               | Claude Code 設定與團隊目錄                                                                 |
| `.claudito/`             | Claude Code 工作階段目錄                                                                   |
| `.codebase-memory/`      | Codebase memory 資料                                                                       |
| `.dockerignore`          | Docker 建置忽略設定                                                                        |

### 已追蹤（New Tracked Files）

| 檔案/目錄                                                                   | 說明                                                                                       |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `maintenance_docs_guide.md`                                                 | 維護文件指南                                                                               |
| `rule.md`, `task.md`, `memory.md`, `plan.md`, `handover.md`, `unit_test.md` | 維護文件                                                                                   |
| `file_index.md`                                                             | 維護文件 — ✅ STAGED（本會話新增）                                                         |
| `apps/desktop/layer/renderer/src/lib/native-menu.web.ts`                    | Desktop native menu web 實作                                                               |
| `apps/desktop/layer/renderer/src/lib/platform-service.ts`                   | Platform service abstraction                                                               |
| `apps/desktop/layer/main/src/lib/image-referer-registry.ts`                 | Image referer registry for desktop                                                         |
| `apps/desktop/layer/main/src/ipc/services/image-referer.ts`                 | Image referer IPC service                                                                  |
| `apps/desktop/layer/renderer/src/hooks/biz/useRegisterImageReferer.ts`      | React hook for image referer registration                                                  |
| `apps/forage/src/auth/plugins/custom-get-providers.ts`                      | SSR auth customGetProviders plugin — ✅ Server plugin 已建立，已啟用於 `auth/index.ts:132` |

---

## P0/P1 狀態觀察

### P0 阻塞性問題（仍待修復）

| Issue                                 | 現況                                                     | 影響                                                                                                                                                                                                                                                                                |
| ------------------------------------- | -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P0-1: serialize-error 版本衝突        | ✅ Fixed                                                 | root package.json 已升級至 13.0.1。commit ahead of origin/dev                                                                                                                                                                                                                       |
| P0-2: isarray@1.0.44 下架             | ⏳ Pending（workaround: `pnpm install --filter forage`） | workspace全域 pnpm install 失敗                                                                                                                                                                                                                                                     |
| P0-3: SSR auth providers 缺失         | ✅ COMPLETED                                             | 前端已實作 FALLBACK_PROVIDERS（`apps/ssr/client/query/users.ts`）、登入/註冊頁面 img conditional rendering（`login/index.tsx`、`register.tsx`）、metadata try/catch（`login/metadata.ts`）；server 端 `customGetProviders` plugin 已啟用於 `auth/index.ts:132`（G-30 ✅ COMPLETED） |
| XSS Prevention (packages/readability) | ✅ Fixed                                                 | sanitize HTML output, TypeScript compiles without errors                                                                                                                                                                                                                            |

### P1 Bug（待修復）

| Issue                          | 現況       | 影響                    |
| ------------------------------ | ---------- | ----------------------- |
| POST /collections FK violation | ⏳ Pending | 不存在的 entryId 回 500 |
| POST /entries/stream 空陣列    | ⏳ Pending | 空 ids[] 回 500         |

### 已完成觀察

- Feed Discovery API: ✅ 已完成，整合測試 42 PASS
- XSS Prevention (packages/readability): ✅ 已修復
- AISpline icon fallback: ✅ Completed
- Feed Crawler Phase 1-3: ✅ All completed
- G-25/G-26 Desktop UI fixes: ✅ All completed
- P0-3 SSR auth: ✅ COMPLETED（customGetProviders plugin + FALLBACK_PROVIDERS frontend）

---

## 環境摘要

### 服務配置

| 組件           | 版本/配置          | 備註                                                   |
| -------------- | ------------------ | ------------------------------------------------------ |
| Node.js        | v25.9.0            | pg-boss requires >=22.12.0                             |
| pnpm           | 10.17.0            | `shamefully-hoist=true`, `node-linker=hoisted`         |
| PostgreSQL     | 15-alpine (Docker) | Port **5433** (5432 occupied by `palimpsest-local-db`) |
| Redis          | 7-alpine (Docker)  | Port 6379                                              |
| Docker Compose | v5.1.2             | OrbStack                                               |

### 服務位址

| 服務       | 位址             | 技術棧                                 |
| ---------- | ---------------- | -------------------------------------- |
| Server API | `localhost:3000` | Hono + better-auth + drizzle + pg-boss |
| SSR Web    | `localhost:2234` | Fastify + React SPA (desktop renderer) |
| PostgreSQL | `localhost:5433` | Docker: `follow-postgres`              |
| Redis      | `localhost:6379` | Docker: `follow-redis`                 |

### Docker Compose 服務

- `follow-postgres` — PostgreSQL 15
- `follow-redis` — Redis 7
- `folo` — SSR Web (Fastify)
- （server 目前以 `pnpm dev` 手動啟動，尚未加入 compose）

### SSR Router

- SSR routes: `/login`, `/register`, `/forget-password`, `/reset-password`, `/share/*`（`SSR_ROUTE_PREFIXES`）
- SPA routes: Desktop web build served via SSR（`dist-external/web`）
- In-memory caching: `getDesktopWebTemplate` 快取 desktop web template
- POSTHOG/SENTRY: **已停用**（透過 env injection）
- VITE_API_URL: 從 `VITE_EXTERNAL_API_URL` 環境變數注入

---

## 已知 Issue

### P0 — 阻塞性問題（server 無法啟動或 pnpm install 失敗）

| #   | Issue                                    | 檔案                | 說明                                                                                                                                                                                                                             |
| --- | ---------------------------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | serialize-error 版本衝突                 | root `package.json` | ✅ 已修復：root 已 pins `serialize-error@13.0.1`。`shamefully-hoist=true` 導致 pg-boss 吃到 hoisted v2.1.0 的問題已解決。                                                                                                        |
| 2   | isarray@1.0.44 被 npm 下架               | pnpm lockfile       | `electron-devtools-installer@4.0.0` -> `readable-stream@2.3.8` -> `isarray@1.0.44`（yanked）。workaround: `pnpm install --filter forage`。永久修復: `.pnpm/settings.yaml` override 或升級依賴                                    |
| 3   | SSR Login: get-providers endpoint 未實作 | `apps/ssr/`         | ✅ 已修復：`customGetProviders` plugin 已啟用於 `auth/index.ts:132`（G-30）。前端已有 FALLBACK_PROVIDERS + conditional img rendering 作為防禦性 fallback。詳見 `docs/logs/2026-06-26/ssr-login-empty-auth-providers-handover.md` |

### P1 — Server Bug（500 錯誤）

| #   | Issue                                     | 檔案                                          | 說明                                                                                                                           |
| --- | ----------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| 3   | POST /collections 不存在的 entryId 回 500 | `apps/forage/src/routes/collections.ts:39-58` | 未預先檢查 entry 是否存在，PostgreSQL FK violation 被 error handler catch 為 500。修復: insert 前加 SELECT check，不存在回 404 |
| 4   | POST /entries/stream 空 ids[] 回 500      | `apps/forage/src/routes/entries.ts:320-331`   | Drizzle `inArray()` 對空陣列拋錯。修復: query 前加 `ids.length === 0` guard，回傳空 stream                                     |

### P2 — 測試覆蓋缺口 / 文件不準確

| #   | Issue                                 | 說明                                      |
| --- | ------------------------------------- | ----------------------------------------- |
| 5   | 3 個 discover/rsshub endpoints 未測試 | 依賴外部 `RSSHUB_API_URL`，需加入條件測試 |

### P3 — Deferred Items

- 30 `.todo` 單元測試待實作
- Input validation hardening (string max lengths, array bounds)
- Rate limiting for batch/refresh endpoints
- Request body size limits for OPML/webhook
- Magic-byte validation for uploads
- Timing-safe inbox secret comparison
- Feed subscription URL protocol validation
- `isCollection` parameter handling in POST /entries
- Spec files update to match implementation

### Security Fixes

| #   | Issue                          | 說明   |
| --- | ------------------------------ | ------ |
| 1   | XSS fix (packages/readability) | 已修復 |

---

## 關鍵決策記錄

| 日期       | 決策                                  | 原因                                                                                            |
| ---------- | ------------------------------------- | ----------------------------------------------------------------------------------------------- |
| 2026-06-24 | pg-boss 為 job queue                  | PostgreSQL-based，不需額外 Redis 依賴                                                           |
| 2026-06-24 | 本地檔案儲存 `./data/uploads/`        | 非 S3/R2，簡化 self-hosting 部署                                                                |
| 2026-06-25 | esbuild bundle for Docker             | 不在 container 內跑 pnpm install，減少 image 體積與相依性地雷                                   |
| 2026-06-26 | Platform abstraction for desktop->web | `IN_ELECTRON`, `WEB_BUILD`, `ipcServices?.` 模式讓 desktop renderer 可建置為 standalone web SPA |
| 2026-06-26 | Mock-based unit tests                 | DB fully mocked via vitest，不需真實 PostgreSQL。Mock chain 結構見 `apps/forage/tests/setup.ts` |
| 2026-06-26 | better-auth Cookie-based session      | Auth middleware 透過 `auth.api.getSession({ headers })` 解析 cookie，**不支援** Bearer token    |

---

## 測試腳本架構

```
scripts/forage/
├── setup-dev.sh           # 一次性環境設定 (.env, Docker, migrations, serialize-error fix)
├── test-endpoints.sh      # 整合測試 orchestrator (共享 auth session)
├── test-lib.sh            # 共用函式庫
├── test-public.sh         # 公開端點 (7 tests)
├── test-auth.sh           # 認證流程 (10 tests)
├── test-crud-1.sh         # feeds/subs/categories/lists (51 tests)
├── test-crud-2.sh         # entries/reads/collections/actions/... (43 tests)
└── run-unit-tests.sh      # vitest mock tests (382 pass, 非整合測試)
```

## API Endpoint 總覽 (72 endpoints, 16 route files)

### Public (no auth)

| Method | Path             | Route File  |
| ------ | ---------------- | ----------- |
| GET    | /health          | index.ts    |
| GET    | /trending/feeds  | trending.ts |
| POST   | /discover        | discover.ts |
| POST   | /entries/preview | entries.ts  |

### Auth (better-auth)

| Method | Path                       |
| ------ | -------------------------- |
| POST   | /better-auth/sign-up/email |
| POST   | /better-auth/sign-in/email |
| POST   | /better-auth/sign-out      |
| GET    | /better-auth/get-session   |

### Authenticated (需要 session cookie)

| Route File       | Endpoints                                                                                                                                                                                      | Count |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| feeds.ts         | GET /, GET /analytics, POST /refresh, POST /reset, GET /claim/message, POST /claim/challenge, GET /claim/list                                                                                  | 7     |
| subscriptions.ts | GET /, POST /, DELETE /, PATCH /, POST /import, POST /parse-opml, GET /export                                                                                                                  | 7     |
| categories.ts    | PATCH /, DELETE /                                                                                                                                                                              | 2     |
| lists.ts         | GET /, GET /list, POST /, PATCH /, DELETE /, GET /feeds, POST /feeds, DELETE /feeds                                                                                                            | 8     |
| entries.ts       | POST / (timeline), POST /stream, GET /readability, GET /check-new, POST /tags/query, GET /read-histories/:id, GET /transcription, POST /preview, GET /, GET /inbox, POST /inbox, DELETE /inbox | 12    |
| reads.ts         | GET /, POST /, DELETE /, POST /all, GET /total-count                                                                                                                                           | 5     |
| collections.ts   | GET /, POST /, DELETE /                                                                                                                                                                        | 3     |
| actions.ts       | GET /, PUT /                                                                                                                                                                                   | 2     |
| inboxes.ts       | GET /, GET /list, POST /, PUT /, DELETE /, POST /email, POST /webhook                                                                                                                          | 7     |
| profiles.ts      | GET /:id, POST /batch                                                                                                                                                                          | 2     |
| settings.ts      | GET /, PATCH /                                                                                                                                                                                 | 2     |
| upload.ts        | POST /avatar, POST /chat-attachment                                                                                                                                                            | 2     |
| messaging.ts     | POST /token, GET /tokens, POST /test                                                                                                                                                           | 3     |
| discover.ts      | POST /, GET /rsshub, GET /rsshub-route, GET /rsshub-analytics                                                                                                                                  | 4     |
| trending.ts      | GET /feeds                                                                                                                                                                                     | 1     |

---

## DB Management

```bash
# Generate new migration after schema changes
cd apps/forage && pnpm db:generate

# Apply migrations
cd apps/forage && pnpm db:migrate

# Connect to PostgreSQL directly
docker exec -it follow-postgres psql -U follow -d follow

# Reset DB (destroy + recreate)
docker compose down -v
rm -rf data/postgresql
docker compose up -d postgres redis
cd apps/forage && pnpm db:generate && pnpm db:migrate
```

Migration 檔案: `apps/forage/drizzle/`，目前一個 migration: `0000_certain_jimmy_woo.sql` (15 tables)。

---

## Quick Start (新開發者)

```bash
# 一次性環境設定
bash scripts/forage/setup-dev.sh

# 啟動 server
cd apps/forage && pnpm dev          # :3000

# 啟動 SSR Web (Docker)
docker compose up -d web            # :2234

# 執行測試
bash scripts/forage/test-endpoints.sh   # 整合測試
bash scripts/forage/run-unit-tests.sh   # 單元測試
```

---

## 下一步建議

1. **P0-2 isarray**: lockfile 修復（`.pnpm/settings.yaml` override 或升級 `electron-devtools-installer`）
2. **Migration 0001**: 合併兩個同名 migration 檔案後 apply（conflict unresolved）
3. **Migration 0002**: apply feeds 4 columns migration（`checkedAt`, `ttl`, `etagHeader`, `lastModifiedHeader`）
4. **Commit changes**: apps/forage/, apps/ssr/, apps/desktop/ 修改待 commit
5. **P1 fix**: collections FK guard + entries/stream empty array guard
6. **Test gap**: 補完 30 個 `.todo` 測試 + 3 個 rsshub endpoint 條件測試
7. **Phase 3 esbuild Docker bundle**: 單檔案 Docker bundle（見 `docs/logs/2026-06-26/server-docker-bundle-handover.md`）
