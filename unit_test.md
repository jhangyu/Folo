---
project: Folo
updated: 2026-06-28T16:30:00+08:00
type: test_strategy
---

# Unit Test Strategy — Folo

This document governs all testing practices for the Folo project. It defines the test infrastructure, inventory, mock patterns, contract-check requirements, execution rules, artifact conventions, known gaps, and watchdog rules.

All rules in this document are mandatory. Deviations require prior user consultation per [Appendix B](#test-execution-rules-appendix-b) of `rule.md`.

---

## Test Infrastructure

### A. Vitest Unit Tests (Mock-Based)

- **Location**: `apps/forage/tests/`
- **Test files**: 18 (16 pass, 2 fully `.todo`-only — analytics, rsshub)
- **Status**: 381 pass, 1 pre-existing failure, 30 `.todo`, 2 skipped
  - ⚠️ 2026-06-28：依賴環境問題（`@rollup/rollup-linux-arm64-gnu` 缺失），無法實際執行驗證。文件數值為上次成功執行結果（commit 13be4748d）。
- **Database**: Fully mocked via `apps/forage/tests/setup.ts` (Drizzle ORM chain mock — no real PostgreSQL)
- **Auth**: Mocked via `vi.mock("../src/auth/index.ts")` — `auth.api.getSession` returns `null` by default
- **Rate limiter**: Mocked as a pass-through no-op in setup.ts
- **Redis**: Mocked — `getRedis` returns `null`, `getCached` passes through the factory function
- **pg-boss**: Mocked — `boss.send` returns `"mock-job-id"`
- **Network**: No real network calls needed (test against mocked Hono `app.request()`)
- **Command**:

  ```bash
  # Run all unit tests
  cd apps/forage && npx vitest run

  # Run specific test file
  cd apps/forage && npx vitest run entries

  # Run via wrapper script
  bash scripts/forage/run-unit-tests.sh
  bash scripts/forage/run-unit-tests.sh entries
  ```

### B. Integration Tests (Real Server)

- **Location**: `scripts/forage/`
- **Orchestrator**: `test-endpoints.sh` — shared cookie jar across all sub-scripts
- **Sub-scripts**:
  | Script | Tests | Purpose |
  |--------|-------|---------|
  | `test-public.sh` | 7 | Public unauthenticated endpoints |
  | `test-auth.sh` | 10 | Sign-up / sign-in / session flow |
  | `test-crud-1.sh` | 51 | Feeds, subscriptions, categories, lists |
  | `test-crud-2.sh` | 43 | Entries, reads, collections, actions |
- **Shared library**: `test-lib.sh` — curl helpers (`check`, `check_json_field`, `check_no_5xx`), `auth_setup`, `auth_cleanup`, `print_summary`
- **Prerequisites**: Running Docker (`postgres` + `redis` healthy), running server on `:3000`
- **Setup**:
  ```bash
  # One-time environment setup
  bash scripts/forage/setup-dev.sh
  # Start server (separate terminal)
  cd apps/forage && pnpm dev
  ```
- **Command**:
  ```bash
  bash scripts/forage/test-endpoints.sh [base_url]
  # Default base_url = http://localhost:3000
  ```
- **Last known result**: 111 PASS, 0 FAIL, 0 SKIP
- **Auth model**: `auth_setup` in `test-lib.sh` signs up a unique user once, captures session cookie, and all sub-scripts share that cookie jar via `auth_curl`. This avoids the rate limiter on `/better-auth/*` endpoints (20 req / 15 min window).

### C. Build Verification

| Target      | Command                                              | Status              |
| ----------- | ---------------------------------------------------- | ------------------- |
| Desktop web | `cross-env WEB_BUILD=1 vite build` in `apps/desktop` | Production build    |
| Server      | esbuild bundle (planned)                             | Not yet implemented |
| SSR         | `pnpm build` in `apps/ssr` (Vite + tsc)              | Production build    |

---

## Test File Inventory

### apps/forage/tests/ — Vitest Mock Tests

| File                    | Lines     | Tests (`it`/`test`) | `.todo` | Status                      |
| ----------------------- | --------- | ------------------- | ------- | --------------------------- |
| `auth.test.ts`          | 1,342     | 77                  | 0       | Passing                     |
| `entries.test.ts`       | 790       | 60                  | 0       | Passing                     |
| `subscriptions.test.ts` | 382       | 31                  | 0       | Passing                     |
| `inboxes.test.ts`       | 392       | 28                  | 0       | Passing                     |
| `lists.test.ts`         | 298       | 29                  | 1       | Passing                     |
| `feeds.test.ts`         | 313       | 24                  | 0       | Passing                     |
| `reads.test.ts`         | 233       | 20                  | 0       | Passing                     |
| `discover.test.ts`      | 160       | 17                  | 0       | Passing                     |
| `trending.test.ts`      | 135       | 15                  | 0       | Passing                     |
| `messaging.test.ts`     | 170       | 15                  | 0       | Passing                     |
| `upload.test.ts`        | 220       | 13                  | 0       | Passing                     |
| `collections.test.ts`   | 141       | 12                  | 0       | Passing                     |
| `actions.test.ts`       | 148       | 11                  | 0       | Passing                     |
| `profiles.test.ts`      | 151       | 10                  | 0       | Passing                     |
| `categories.test.ts`    | 105       | 10                  | 0       | Passing                     |
| `settings.test.ts`      | 143       | 10                  | 0       | Passing                     |
| `analytics.test.ts`     | 18        | 0                   | 7       | Skipped (route not mounted) |
| `rsshub.test.ts`        | 63        | 0                   | 22      | Skipped (route not mounted) |
| **Total**               | **5,204** | **381**             | **30**  | —                           |

### apps/desktop/ — Vitest Component/Unit Tests

Desktop tests are spread across two layers:

**Main process** (`apps/desktop/layer/main/src/`):

| File                                        | Purpose                      |
| ------------------------------------------- | ---------------------------- |
| `ipc/services/integration.test.ts`          | Integration IPC service      |
| `ipc/services/obsidian-frontmatter.test.ts` | Obsidian frontmatter parsing |
| `lib/auth-cookies.test.ts`                  | Auth cookie handling         |
| `lib/cli-session-sync.test.ts`              | CLI session sync             |
| `lib/proxy.test.ts`                         | Proxy configuration          |
| `lib/tray.test.ts`                          | System tray                  |
| `updater/api.test.ts`                       | Update API client            |
| `updater/hot-updater.test.ts`               | Hot update mechanism         |
| `updater/index.test.ts`                     | Update orchestrator          |

**Renderer process** (`apps/desktop/layer/renderer/src/`):

| File                                                                            | Lines | Purpose                                  |
| ------------------------------------------------------------------------------- | ----- | ---------------------------------------- |
| `modules/app-layout/ai/AISplineButton.test.tsx`                                 | 184   | AI Spline button rendering + interaction |
| `modules/entry-column/context/EntriesContext.test.tsx`                          | —     | Entry list context                       |
| `modules/entry-column/hooks/useEntriesQuery.test.tsx`                           | —     | Entry query hook                         |
| `modules/entry-column/hooks/useScrollMarkReadGracePeriod.test.tsx`              | —     | Scroll-based mark-read                   |
| `modules/entry-column/hooks/useEntryMarkReadHandler.test.ts`                    | —     | Mark-read handler                        |
| `modules/entry-column/hooks/filter-local-entry-ids.test.ts`                     | —     | Local entry filtering                    |
| `modules/entry-column/refresh-reset.test.ts`                                    | —     | Refresh/reset behavior                   |
| `modules/entry-column/scroll-reset.test.ts`                                     | —     | Scroll reset behavior                    |
| `modules/entry-column/translation.spotlight.test.tsx`                           | —     | Translation spotlight                    |
| `modules/entry-content/components/entry-read-history/EntryReadHistory.test.tsx` | —     | Read history component                   |
| `modules/entry-content/components/layouts/content-selection.test.ts`            | —     | Content selection                        |
| `modules/action/rule-card.test.tsx`                                             | —     | Action rule card                         |
| `modules/action/segment.test.tsx`                                               | —     | Action segment                           |
| `modules/ai-chat/components/layouts/ChatBottomPanel.styles.test.ts`             | —     | Chat panel styles                        |
| `modules/ai-chat/utils/rate-limit.test.ts`                                      | —     | Rate limiting utility                    |
| `modules/integration/custom-integration-manager.test.ts`                        | —     | Integration manager                      |
| `modules/player/entry-tts.test.ts`                                              | —     | TTS entry playback                       |
| `modules/renderer/spotlight.test.tsx`                                           | —     | Renderer spotlight                       |
| `modules/settings/helper/sync-queue.test.ts`                                    | —     | Settings sync queue                      |
| `modules/settings/tabs/spotlight.test.tsx`                                      | —     | Settings tab spotlight                   |
| `lib/__tests__/export.test.ts`                                                  | —     | Export utility                           |
| `lib/__tests__/font-family.test.ts`                                             | —     | Font family                              |
| `lib/__tests__/mas-review.test.ts`                                              | —     | MAS review                               |
| `lib/__tests__/parse-html.test.ts`                                              | —     | HTML parsing                             |
| `components/ui/ai-summary-card/spotlight.test.tsx`                              | —     | AI summary card                          |
| `components/ui/markdown/renderers/BlockImage.test.tsx`                          | —     | Block image renderer                     |
| `components/ui/markdown/spotlight.test.tsx`                                     | —     | Markdown spotlight                       |
| `providers/context-menu-provider.test.tsx`                                      | —     | Context menu provider                    |
| `store/utils/helper.test.ts`                                                    | —     | Store helper                             |

### scripts/forage/ — Shell Integration Test Scripts

| Script              | Description                                                                                 |
| ------------------- | ------------------------------------------------------------------------------------------- |
| `test-endpoints.sh` | Orchestrator: runs all 4 sub-suites                                                         |
| `test-lib.sh`       | Shared library: check, check_json_field, auth_setup, auth_curl, auth_cleanup, print_summary |
| `test-public.sh`    | Public endpoint tests (7 tests)                                                             |
| `test-auth.sh`      | Auth flow tests (10 tests)                                                                  |
| `test-crud-1.sh`    | Feeds, subscriptions, categories, lists (51 tests)                                          |
| `test-crud-2.sh`    | Entries, reads, collections, actions (43 tests)                                             |
| `run-unit-tests.sh` | Vitest unit test wrapper                                                                    |
| `setup-dev.sh`      | One-time Docker + migration setup                                                           |

---

## Mock Patterns (Critical)

### Drizzle ORM Database Mock (`tests/setup.ts`)

The entire database layer is mocked with a chained-proxy pattern so Drizzle query builder calls work transparently:

```typescript
// Chainable methods — all return `this` so chaining works seamlessly
select / insert / update / delete / from / where / values / set
  → mockReturnThis()

limit / offset / orderBy / leftJoin / innerJoin / groupBy / having
  → mockReturnThis()

onConflictDoUpdate / onConflictDoNothing
  → mockReturnThis()

// TERMINAL methods — mockResolvedValue, do NOT chain .execute() after
returning → mockResolvedValue([])
execute  → mockResolvedValue([])     // resolves the query chain

// Transaction: runs the callback with a separate chain mock (`txChain`)
transaction → mockImplementation(async (fn) => fn(txChain))
```

#### CRITICAL RULE: `returning()` is terminal

`returning()` is a terminal mock (resolves directly with `mockResolvedValue`). Calling `.execute()` after `.returning()` causes test failures because `execute` on a resolved promise is not a function. This was the root cause of multiple test failures fixed in Round 4.

**Correct pattern (insert + returning)**:

```typescript
// Use mockResolvedValueOnce on returning() — NO .execute() after
vi.mocked((db as any).returning).mockResolvedValueOnce([expectedRow])
// Test calls: db.insert(table).values(data).returning()
// returning() resolves to [expectedRow] directly
```

**Incorrect pattern (DO NOT USE)**:

```typescript
// BROKEN: .returning() already resolves — there is no .execute() to chain
db.insert(table).values(data).returning().execute() // TypeError
```

#### Happy-path read tests

For read queries that resolve via `.execute()`:

```typescript
// Override the terminal execute mock with specific data
vi.mocked((db as any).execute).mockResolvedValueOnce([rowData])
// Test calls: db.select().from(table).where(...).execute()
// execute() resolves to [rowData]
```

### Auth Mock (`tests/setup.ts`)

```typescript
vi.mock("../src/auth/index.ts", () => ({
  auth: {
    api: {
      getSession: vi.fn().mockResolvedValue(null), // default: unauthenticated
    },
    handler: vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ error: "Not implemented" }), { status: 501 }),
      ),
  },
}))
```

#### Auth test helpers

- **`mockHandlerStatus(401)`**: Set before unauthenticated requests to better-auth endpoints. Overrides the default 501 handler with a 401 response, simulating an unauthenticated state.
- **`mockGetSession(userData)`**: Inject a mock user session for authenticated-request tests.

### Redis / Cache Mock

```typescript
vi.mock("../src/cache/index.ts", () => ({
  getRedis: vi.fn().mockResolvedValue(null),
  getCached: vi.fn().mockImplementation(
    async (_key, _ttl, fn) => fn(), // always calls the factory function
  ),
  invalidateCache: vi.fn().mockResolvedValue(undefined),
}))
```

### Other Mocks

- **Rate limiter**: Mocked as pass-through — `rateLimiter()` returns a middleware that always calls `next()`.
- **pg-boss**: `boss.send` returns `"mock-job-id"`; `startBoss` does nothing.
- **`@hono/node-server`**: `serve` is mocked as a no-op (tests use `app.request()` directly).

---

## Contract Check Requirements (Appendix C)

Per `rule.md` Appendix C, all new or modified stage test tools MUST implement contract checks before quality/correctness comparison.

### Minimum Contract Checks by Domain

| Domain           | Required Contract Checks                                                                 |
| ---------------- | ---------------------------------------------------------------------------------------- |
| HTTP API         | Status code range, Content-Type header, JSON structure validity, required field presence |
| Database         | Row count, column count, data type of returned fields, primary key presence              |
| Binary/media     | Buffer length, MIME type, dimension/size, encoding/layout                                |
| Component render | Element count in DOM, attribute presence, event handler attachment                       |
| Data transform   | Input range, output range, input/output type consistency                                 |

### Contract Check Rules

1. Every test MUST execute contract checks before quality/correctness comparison and output `[Contract] PASS/FAIL`.
2. Contract failure MUST abort the test — no further comparison or assertions allowed.
3. Comparison tests must explicitly label input/output scopes (e.g., "pre vs post", "baseline vs candidate", "fixture A vs fixture B"). Mixing scopes is forbidden.
4. Tests without contract checks are considered incomplete and cannot serve as valid results.

**Current status**: No contract checks have been implemented yet. This is a mandatory gap per Appendix C.

---

## Test Execution Rules (Appendix B)

Per `rule.md` Appendix B:

1. **All tests MUST be executed.** Skipping tests for any reason is forbidden.
2. **Test logic changes require prior user consultation.** Do not modify test logic without approval.
3. **Results MUST be reported truthfully.** Suppressing, hiding, or misrepresenting failures is forbidden.
4. **Failures require scientific root cause analysis.** Identify the specific cause; do not guess.
5. **Prefer existing tools.** Use the tools listed in [Build and Test Tools](#build-and-test-tools) rather than writing new one-off scripts.

---

## Build and Test Tools (Appendix D)

Per `rule.md` Appendix D:

| Tool                | Path                                   | Purpose                                         |
| ------------------- | -------------------------------------- | ----------------------------------------------- |
| vitest              | `apps/forage/node_modules/.bin/vitest` | Mock-based unit test runner                     |
| `test-endpoints.sh` | `scripts/forage/test-endpoints.sh`     | Integration test orchestrator                   |
| `test-lib.sh`       | `scripts/forage/test-lib.sh`           | Shared test functions (check, auth_setup, etc.) |
| `test-public.sh`    | `scripts/forage/test-public.sh`        | Public endpoint integration tests               |
| `test-auth.sh`      | `scripts/forage/test-auth.sh`          | Auth flow integration tests                     |
| `test-crud-1.sh`    | `scripts/forage/test-crud-1.sh`        | CRUD: feeds, subs, categories, lists            |
| `test-crud-2.sh`    | `scripts/forage/test-crud-2.sh`        | CRUD: entries, reads, collections, actions      |
| `run-unit-tests.sh` | `scripts/forage/run-unit-tests.sh`     | Convenience wrapper for vitest                  |
| `setup-dev.sh`      | `scripts/forage/setup-dev.sh`          | One-time Docker + migration setup               |
| `pnpm db:generate`  | (in `apps/forage/`)                    | Generate Drizzle migration files                |
| `pnpm db:migrate`   | (in `apps/forage/`)                    | Apply Drizzle migrations                        |
| `pnpm build:web`    | (in `apps/desktop/`)                   | Desktop web production bundle                   |
| `pnpm build`        | (in `apps/ssr/`)                       | SSR production bundle                           |

**Rule**: Do not create one-off test scripts when these tools can satisfy the requirement. If a tool gap exists, document it in the task log and extend the existing tool first.

---

## Artifact Conventions (Appendix E)

Per `rule.md` Appendix E:

1. **All binary/intermediate artifacts go to `<repo_root>/artifacts/`** — this directory is overwritten per test run.
2. **Never write artifacts to `docs/logs/` or its subdirectories.** Intermediate binary blobs pollute the repo.
3. `docs/logs/` is for **markdown reports and small attachments** only.
4. CLI tools use `--output` for markdown reports and `--artifact-dir` (default: `artifacts/`) for binary output.
5. New probe/one-off test scripts must follow rule 1 — `docs/logs/` must not be hardcoded as output directory.

---

## Known Gaps

| Gap                       | Severity | Description                                                                                                                                                    |
| ------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 30 `.todo` tests          | Medium   | 7 in analytics, 22 in rsshub, 1 in lists — routes not yet wired                                                                                                |
| No contract checks        | **High** | Appendix C requirement — zero tests implement contract validation                                                                                              |
| analytics route           | Low      | `POST /data/analytics` not mounted; 7 `.todo` tests document expected contract                                                                                 |
| rsshub route              | Low      | `GET/POST/DELETE /rsshub` not mounted; 22 `.todo` tests document expected contract; needs `RSSHUB_API_URL` env var                                             |
| rsshub via discover       | Low      | 3 discover/rsshub proxy endpoints untested (depend on `RSSHUB_API_URL`)                                                                                        |
| No E2E tests              | Medium   | No Playwright or browser-based end-to-end tests                                                                                                                |
| No load/performance tests | Low      | No k6, autocannon, or similar load-test tooling                                                                                                                |
| Rate limiter caveat       | Low      | `/better-auth/*` limited to 20 req/15 min — restart server between test runs or space out requests                                                             |
| Desktop tests fragmented  | Low      | No unified test runner for main + renderer desktop tests; no CI integration                                                                                    |
| PATH→EP_PATH rename       | Low      | `test-endpoints.sh` custom variable renamed from `PATH` to `EP_PATH` to avoid overriding system environment variable (commit 13be4748d); documentation updated |

---

## Watchdog Rules

### PATH Variable Naming Convention

- **自訂 shell 變數避免使用 `PATH`，用 `EP_PATH` 取代** — 見上方 G-21
- `test-endpoints.sh` 內所有自訂路徑變數已使用 `EP_PATH`，不再覆寫系統環境變數

### After Any Code Change

1. Run **vitest unit tests**: `bash scripts/forage/run-unit-tests.sh`
2. Run **integration tests** (if server code changed): `bash scripts/forage/test-endpoints.sh`
3. Run **desktop build** (if frontend code changed): `cross-env WEB_BUILD=1 vite build` in `apps/desktop`

### Before Merge

- All vitest tests must pass (0 failures, `.todo` count must not increase)
- All integration tests must pass (0 failures)
- No regression in build verification
- Test file inventory in this document must be updated if files are added, removed, or renamed

### New Endpoints

- Require **both** vitest unit tests + integration test cases in the appropriate `test-crud-*.sh` script
- Tests must include: happy path, auth failure (401), validation errors (400), not-found (404 if applicable)
- Security-sensitive endpoints (auth, session, data mutation) require additional manual review

### Server Restart Between Test Runs

The better-auth rate limiter counts 20 requests per 15-minute window per IP. When running `test-endpoints.sh` back-to-back, restart the server or wait 15 minutes between runs to avoid tripping the rate limit.

### `.todo` Hygiene

- `.todo` test count must not increase in any PR
- When wiring a previously unmounted route (analytics, rsshub), convert all its `.todo` tests to real assertions in the same PR
