# Maintenance Docs Bootstrap Guide

本指南提供 5 份核心維護文檔的 bootstrap 模板與建立順序建議，供全新專案或尚未建立維護文檔的既有專案使用。

> **涵蓋範圍**：`file_index.md` / `handover.md` / `plan.md` / `task.md` / `unit_test.md`
>
> **不涵蓋**：`memory.md`（由對話流程自動維護）、`rule.md`（本專案的開發 S.O.P.，手動建立）
>
> **位置約定**：所有維護文檔與本指南必須位於 `rule.md` 的同級目錄（repo root）。

---

## 建議建立順序

1. **`plan.md`** — 先定義專案目標、大階段（Phase）與里程碑，作為所有後續文檔的錨點
2. **`file_index.md`** — 建立全專案檔案地圖，讓 AI 與開發者能快速定位程式碼
3. **`task.md`** — 從 `plan.md` 的 Phase 拆解出具體任務，建立追蹤看板
4. **`unit_test.md`** — 定義測試策略、工具鏈與 Watchdog 規則
5. **`handover.md`** — 最後撰寫，摘要當前專案狀態、中斷點與關鍵決策

---

## Templates

### 1. plan.md Template

```markdown
---
project: "<專案名稱>"
version: "0.1.0"
last_updated: "YYYY-MM-DD"
status: drafting | active | archived
---

# 專案總體規劃 (Project Plan)

## Phase 1: <階段名稱>

- **目標**: <階段目標描述>
- **狀態**: not_started | in_progress | completed
- **預計完成**: YYYY-MM-DD
- **關鍵交付物**:
  - [ ] <交付物 1>
  - [ ] <交付物 2>

## Phase 2: <階段名稱>

- **目標**: <階段目標描述>
- **狀態**: not_started
- **預計完成**: YYYY-MM-DD
- **關鍵交付物**:
  - [ ] <交付物 1>

## Phase N: <階段名稱>

...

---

## 變更記錄

| 日期       | Phase | 變更摘要 |
| ---------- | ----- | -------- |
| YYYY-MM-DD | —     | 初始建立 |
```

---

### 2. file_index.md Template

```markdown
---
last_updated: "YYYY-MM-DD"
scope: "全專案"
---

# 專案檔案地圖 (File Index)

## 目錄結構總覽

\`\`\`text
<repo_root>/
├── apps/
│ ├── server/ # 後端 API (Hono + Drizzle + better-auth)
│ │ ├── src/
│ │ │ ├── routes/ # API 路由處理器
│ │ │ ├── db/ # 資料庫 schema 與 migration
│ │ │ ├── auth/ # 認證配置
│ │ │ └── lib/ # 共用工具函式
│ │ └── tests/ # 測試程式碼
│ ├── desktop/ # 桌面應用 (Electron)
│ └── ssr/ # SSR Web 前端 (Fastify + Vite)
├── packages/
│ └── internal/ # 內部共用套件
├── scripts/ # 開發 / 測試 / 部署腳本
├── data/ # 本地儲存 (uploads, DB files)
├── docs/
│ └── logs/ # 開發日誌 (按 YYYY-MM-DD 分目錄)
└── docker-compose.yml # 本地開發容器配置
\`\`\`

## 關鍵檔案對照表

| 目錄/檔案                       | 用途                        | 備註                                      |
| ------------------------------- | --------------------------- | ----------------------------------------- |
| `apps/server/src/index.ts`      | Server 進入點               | Hono app 初始化                           |
| `apps/server/src/routes/`       | API 端點實作                | 16 個 route 檔案, 72 endpoints            |
| `apps/server/src/auth/index.ts` | better-auth 配置            | DB adapter, plugins                       |
| `apps/server/src/db/schema.ts`  | Drizzle ORM schema          | 15 tables                                 |
| `apps/server/drizzle/`          | DB migration 檔案           | \`pnpm db:generate\` 產出                 |
| `scripts/server/`               | Server 測試與設定腳本       | setup-dev, test-endpoints, run-unit-tests |
| `docker-compose.yml`            | 本地 infra (postgres+redis) | Port 5433 (非標準)                        |
| `apps/ssr/`                     | SSR Web 前端                | Fastify + React SPA                       |

## 測試腳本索引

| 腳本                               | 用途            | 執行方式                                  |
| ---------------------------------- | --------------- | ----------------------------------------- |
| `scripts/server/test-endpoints.sh` | 全 API 整合測試 | \`bash scripts/server/test-endpoints.sh\` |
| `scripts/server/run-unit-tests.sh` | Vitest 單元測試 | \`bash scripts/server/run-unit-tests.sh\` |
| `scripts/server/setup-dev.sh`      | 一次性環境設定  | \`bash scripts/server/setup-dev.sh\`      |
```

---

### 3. task.md Template

```markdown
---
last_updated: "YYYY-MM-DD"
total_tasks: 0
completed_tasks: 0
---

# 任務追蹤看板 (Task Board)

## 🔴 現在進行中 (ACTIVE)

- **Task**: <任務名稱 / 編號>
- **Log File**: [Task*<ID>*<Name>.md](docs/logs/YYYY-MM-DD/Task_<ID>_<Name>.md)
- **中斷點與交接 (Handover)**: <簡述已完成內容、下一步要做什麼、待確認事項>

---

## Phase 1: <階段名稱>

### Task 1.1: <任務名稱>

- **狀態**: pending | in_progress | completed | blocked
- **描述**: <任務簡述>
- **Log File**: [Task*<ID>*<Name>.md](docs/logs/YYYY-MM-DD/Task_<ID>_<Name>.md)
- **Blocked by**: <依賴的 Task ID，無則省略>

### Task 1.2: <任務名稱>

- **狀態**: pending
- **描述**: <任務簡述>
- **Log File**: —

---

## Backlog

- [ ] <未排程任務 1>
- [ ] <未排程任務 2>
```

---

### 4. unit_test.md Template

```markdown
---
last_updated: "YYYY-MM-DD"
test_framework: "<vitest | jest | 其他>"
total_tests: 0
passing: 0
failing: 0
todo: 0
---

# 測試策略與 Watchdog (Unit Test Strategy)

## 測試基礎設施

| 項目        | 配置                                           |
| ----------- | ---------------------------------------------- |
| Test Runner | Vitest                                         |
| Mock 策略   | vi.mock (DB fully mocked，不需真實 PostgreSQL) |
| Test DB     | 無（所有 DB 操作透過 mock）                    |
| CI 整合     | —                                              |

## 既有測試/編譯工具

| 工具/腳本                          | 用途                 | CLI                                     |
| ---------------------------------- | -------------------- | --------------------------------------- |
| `scripts/server/run-unit-tests.sh` | 執行 vitest 單元測試 | `bash scripts/server/run-unit-tests.sh` |
| `scripts/server/test-endpoints.sh` | 執行全 API 整合測試  | `bash scripts/server/test-endpoints.sh` |

## Watchdog 規則

1. **禁止跳過測試**：所有 `unit_test.md` 或測試計畫中定義的測試案例都必須執行
2. **結果如實回報**：無論測試結果好壞，必須如實回報
3. **契約檢查**：新增或修改的測試工具必須先執行契約檢查並輸出 `[Contract] PASS/FAIL`
4. **既有工具優先**：執行測試與編譯時，預設使用既有工具，避免重寫臨時測試碼

## 測試目錄結構

\`\`\`text
apps/server/tests/
├── setup.ts # 全域 mock 配置
├── auth.test.ts # 認證相關測試
├── routes/ # 各 route 的單元測試
└── specs/ # 測試規格檔
\`\`\`

## 當前測試狀態

- **Pass**: 0
- **Fail**: 0
- **Todo**: 0
```

---

### 5. handover.md Template

```markdown
---
date: "YYYY-MM-DD"
status: active
previous_handover: ""
---

# 短期交接摘要 (Handover)

## 近期完成工作

| 日期       | 項目       | 狀態      |
| ---------- | ---------- | --------- |
| YYYY-MM-DD | <項目描述> | completed |

## 當前中斷點

- **已完成**: <簡述>
- **下一步**: <簡述>
- **待確認**: <簡述>

## 關鍵決策記錄

| 日期       | 決策       | 原因       |
| ---------- | ---------- | ---------- |
| YYYY-MM-DD | <決策內容> | <決策原因> |

## 環境摘要

| 組件       | 版本/配置 | 備註 |
| ---------- | --------- | ---- |
| Node.js    | —         | —    |
| pnpm       | —         | —    |
| PostgreSQL | —         | —    |
| Redis      | —         | —    |

## 已知 Issue

| 嚴重度 | Issue        | 狀態 |
| ------ | ------------ | ---- |
| P0     | <阻塞性問題> | open |

## 下一步建議

1. <建議 1>
2. <建議 2>
```

---

## 補充說明

### 與 rule.md 的關係

`rule.md` 是整個開發流程的 S.O.P.（標準作業程序），定義了文檔的「如何使用」。本指南則是「如何建立這些文檔」的 bootstrap 模板。兩者互補：

- `rule.md` 說明了各文檔的**職責**、**格式要求**（如 YAML frontmatter、ACTIVE 區塊）與**更新時機**
- 本指南提供了可直接複製使用的**初始模板**

### 建立後的下一步

完成 5 份文檔的初始建立後：

1. 通知所有團隊成員文檔位置與使用方式
2. 在第一輪開發中根據實際需求迭代更新各文檔的結構
3. 確保 `memory.md` 在每輪對話結束前更新（見 `rule.md` 規範）
4. 將本指南加入 `.gitignore` 或保留作為新成員 onboarding 參考（團隊自行決定）
