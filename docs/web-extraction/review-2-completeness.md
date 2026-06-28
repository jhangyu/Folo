# Review 2: Completeness & Integration

## Verdict: NEEDS_REVISION

All three plans significantly undercount runtime crash bugs and share a fundamental gap: no deployment strategy for the full web app. Area 3's approach of directly modifying shared files would break the Electron build.

---

## Findings

### [CRITICAL] Multiple `.then()` on `undefined` crashes — only 1 of 6 identified

- **Area**: Cross-area (Area 1 claims safe, Area 2 found 1, Area 3 missed all)
- **Root cause**: `createIpcProxy(undefined)` returns `null` (verified in `node_modules/electron-ipc-decorator/dist/client.js` source: `if (!ipc) { return null }`). When `ipcServices` is `null`, `ipcServices?.method()` evaluates to `undefined` via optional chaining. Calling `.then()` on `undefined` throws `TypeError`.
- **Area 1's incorrect claim**: "null ipcServices is already handled gracefully" and "all call sites use `ipcServices?.method()` optional chaining → silently returns `undefined`". This is only true for call sites that don't chain `.then()`. Many DO chain `.then()`.

**Confirmed crash sites:**

| #   | File                                          | Line | Pattern                                                        | Reachable on Web?                                                                                                     | Identified by Plans? |
| --- | --------------------------------------------- | ---- | -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | -------------------- |
| 1   | `providers/setting-sync.tsx`                  | 28   | `ipcServices?.dock.cancelPollingUpdateUnreadCount().then(...)` | **YES — app startup** (SettingSync renders from root-providers.tsx:53)                                                | ❌ NO                |
| 2   | `providers/setting-sync.tsx`                  | 44   | `ipcServices?.dock.setDockBadge(unreadCount).then(...)`        | **YES — app startup** (`showDockBadge` defaults to `true` per `packages/internal/shared/src/settings/defaults.ts:62`) | ❌ NO                |
| 3   | `modules/settings/tabs/general.tsx`           | 60   | `ipcServices?.setting.getLoginItemSettings().then(...)`        | **YES — Settings > General**                                                                                          | ❌ NO                |
| 4   | `modules/settings/tabs/notifications.tsx`     | 31   | `ipcServices?.setting.getMessagingToken().then(...)`           | **YES — Settings > Notifications**                                                                                    | ❌ NO                |
| 5   | `modules/panel/cmdn.tsx`                      | 35   | `ipcServices?.app.readClipboard().then(...)`                   | **YES — Quick Add panel**                                                                                             | ✅ Area 2            |
| 6   | `modules/settings/tabs/integration/index.tsx` | 50   | `ipcServices?.app.checkPathExists(vaultPath).then(...)`        | Conditional (only if `vaultPath` is set)                                                                              | ❌ NO                |

- **Impact**: Crash #1 and #2 happen AT APP STARTUP. The web app is completely unusable. `SettingSync` renders from `root-providers.tsx` line 53 (always rendered). `showDockBadge` defaults to `true`. The second useEffect fires when `unreadCount` changes (initial render: `prevCount.current` is `null`, `unreadCount` is 0, `null === 0` is `false` → proceeds to crash line).
- **Fix required**: ALL `.then()` calls on `ipcServices?.` chains must be wrapped in `Promise.resolve()` (like `cmdf.tsx:31` already does correctly: `Promise.resolve(ipcServices?.app.readClipboard()).then(...)`), OR guarded by `if (!ipcServices) return` before the chain.

**Safe pattern (already used in cmdf.tsx):**

```typescript
Promise.resolve(ipcServices?.app.readClipboard()).then((text) => { ... })
```

**Unsafe pattern (crashes on web):**

```typescript
ipcServices?.app.readClipboard().then((text) => { ... })
```

---

### [CRITICAL] No deployment strategy for the full web app

- **Area**: Cross-area (none of the 3 plans address this)
- **Issue**: The plans describe making the desktop renderer web-compatible, but none address HOW the resulting web app will be served in production.

**Current infrastructure analysis:**

- `apps/ssr/` is a **separate lightweight Fastify app** with its own client pages (`login`, `register`, `forget-password`, `reset-password`). It does NOT contain the full RSS reader UI. Its main page (`(main)/index.tsx`) renders: `<div>(*' v`\*) Hello, Folo</div>`.
- The `docker-compose.yml` `web` service uses `apps/ssr/Dockerfile`, which only builds and serves the SSR app — NOT the desktop web build.
- The desktop `build:web` script outputs to `out/web/`, but nothing serves this directory.
- The SSR Dockerfile runs `pnpm --filter @follow/ssr build`, which does NOT trigger `build:web` in the desktop package.

**Fix required**: A plan must specify one of:

1. **Integrate into SSR**: Modify the SSR app to serve the desktop web build output as the main SPA, with the SSR handling SEO meta injection for all routes (current behavior for crawlers) plus serving static assets from `out/web/`.
2. **Separate Docker service**: Create a new Dockerfile/service that builds the desktop web app and serves it via nginx/caddy.
3. **Merge SSR and desktop web**: Use the SSR app as the entry point for the full web app (replacing the placeholder "Hello, Folo" index page).

---

### [CRITICAL] Area 3's direct file modifications would break the Electron build

- **Area**: Area 3
- **Issue**: Area 3 proposes directly modifying shared source files (e.g., changing `const ViewTag = IN_ELECTRON ? "webview" : "iframe"` to `const ViewTag = "iframe"`, removing `IN_ELECTRON` imports). These files are shared between the Electron and web builds.

**How the dual-build works:**

- `vite.config.electron-render.ts` defines `ELECTRON: "true"` → `IN_ELECTRON` evaluates to `true` at build time
- `vite.config.ts` (web) defines `ELECTRON: "false"` → `IN_ELECTRON` evaluates to `false` at build time
- Vite's dead code elimination handles the rest — ternaries like `IN_ELECTRON ? "webview" : "iframe"` are already compiled to the correct value per platform

**If Area 3's changes are applied:**

- `SourceContentView.tsx`: Hardcoded `"iframe"` → Electron build loses `<webview>` support
- `useEntryActions.tsx`: BitTorrent `hide: true` → Electron build loses BitTorrent download action
- `useFeedActions.tsx`: Hardcoded `"words.newTab"` → Electron build shows wrong label

**Fix required**: Area 3 should:

1. **Leave most files unchanged** — the `IN_ELECTRON` ternaries already work correctly for both builds. No modification needed.
2. Only fix actual bugs (the `.then()` on undefined pattern in `useEntryActions.tsx`).
3. If cleaner web code is desired, create `.web.ts` variants (using the existing `createPlatformSpecificImportPlugin("web")` mechanism) instead of modifying shared files.

---

### [MAJOR] Area 1 incorrectly claims `native-menu.ts` is the only crash risk

- **Area**: Area 1
- **File**: `lib/native-menu.ts:11`
- **Issue**: Area 1 identifies only ONE crash in its scope (`native-menu.ts` line 11: `if (!window.electron) throw new Error("electron is not available")`). However, the `.then()` on `undefined` pattern is the more dangerous crash vector, and Area 1 misses the instances in `providers/setting-sync.tsx` which ARE in Area 1's scope (providers).
- **Fix required**: Area 1 must audit ALL files in its scope for the `.then()` on `ipcServices?.` pattern and fix them.

---

### [MAJOR] Area 2 significantly undercounts crash bugs in its scope

- **Area**: Area 2
- **Issue**: Area 2 correctly identifies the `cmdn.tsx` crash but misses 3 other crashes in its own scope:
  - `general.tsx:60` — settings tab
  - `notifications.tsx:31` — settings tab
  - `integration/index.tsx:50` — settings tab
- **Fix required**: Area 2 must audit ALL settings tabs for the `.then()` on `ipcServices?.` pattern.

---

### [MAJOR] `useProxySetting.ts` atom `onMount` crash risk

- **Area**: Area 2
- **File**: `hooks/biz/useProxySetting.ts:10`
- **Issue**: `proxyAtom.onMount` calls `ipcServices?.setting.getProxyConfig().then(...)`. Currently safe because `useProxyValue()` is only called from `NettingSetting` (guarded by `IN_ELECTRON` in `general.tsx:169`). BUT: if any future code calls `useProxyValue()` without a guard, the atom's `onMount` fires and crashes. This is a latent bug.
- **Fix required**: Wrap the `.then()` in `Promise.resolve()` as a defensive measure, or add an `if (!ipcServices) return` guard inside `onMount`.

---

### [MINOR] `about.tsx` version badge — existing globals already defined for web

- **Area**: Area 2
- **Issue**: Area 2 flags `APP_VERSION`, `APP_NAME`, `GIT_COMMIT_SHA` as potential `ReferenceError` risks on web. This is incorrect — these are defined in `viteRenderBaseConfig.define` (lines 79-83 of `configs/vite.render.config.ts`), which is imported by BOTH the electron render config and the web config (`vite.config.ts` line 303: `...viteRenderBaseConfig.define`). They are available in all builds.
- **Impact**: Low — Area 2 correctly identified this as "Area 1's concern" and noted it's low risk. Confirmed as non-issue.

---

### [MINOR] `CHANGELOG_CONTENT` may be empty string on web, not undefined

- **Area**: Area 2
- **File**: `modules/upgrade/container.tsx:74`
- **Issue**: Area 2 flags `CHANGELOG_CONTENT` as a potential `ReferenceError`. In reality, `getChangelogFileContent()` in `vite.render.config.ts` returns `""` on failure (line 28: `catch { return "" }`), and it's defined via `JSON.stringify(changelogFile)` (line 90). So `CHANGELOG_CONTENT` is always defined — it's just an empty string if the changelog file doesn't exist. Not a crash risk.
- **Impact**: None.

---

## End-to-End Flow Verification

### 1. Login → Main feed view

- **Status**: ⚠️ BLOCKED BY STARTUP CRASH
- **Path**: `main.tsx` → `router.web.tsx` (BrowserRouter) → `App.tsx` → `RootProviders` → `SettingSync` → `useUpdateDockBadge` → **CRASH at `ipcServices?.dock.setDockBadge(unreadCount).then(...)`**
- The web app will not render at all due to the unhandled `TypeError` in `SettingSync`.
- **After crash fix**: Login flow is correctly implemented. `Form.tsx` has explicit `IN_ELECTRON` / web branches. `loginHandler("credential", "browser")` uses better-auth client. Browser cookie handling is correct with `credentials: "include"` in `api-client.ts`.

### 2. Browse feeds → Click entry → Read content

- **Status**: ⚠️ BLOCKED BY STARTUP CRASH (same as above)
- **After crash fix**: Feed browsing uses React Query + server API — fully web-compatible. Entry content rendering uses `@follow/store` (Zustand) — no Electron deps. `SourceContentView.tsx` already uses `<iframe>` on web via `IN_ELECTRON` ternary.

### 3. Open settings → Change theme

- **Status**: ⚠️ PARTIAL — Theme works, but General and Notifications tabs crash
- `useSyncTheme` correctly exports `useSyncThemeWebApp` on web (line 32: `IN_ELECTRON ? useSyncThemeElectron : useSyncThemeWebApp`). Theme switching works.
- General tab crashes on mount (`getLoginItemSettings().then(...)`).
- Notifications tab crashes on mount (`getMessagingToken().then(...)`).

### 4. Subscribe to new feed

- **Status**: ⚠️ BLOCKED — CmdN (Quick Add) panel crashes on web
- `cmdn.tsx` crash at line 35 (identified by Area 2).
- **After crash fix**: Feed subscription flow uses server API — web-compatible.

### 5. Search / Command palette

- **Status**: ✅ WORKS (with caveats)
- Command palette (`cmdk`) uses Jotai atoms + React — no Electron deps.
- CmdF (Find in Page) is guarded by `{IN_ELECTRON && <CmdF />}` in `MainDestopLayout.tsx` — hidden on web, browser's native Ctrl+F works instead.
- Note: `cmdf.tsx` correctly uses `Promise.resolve(ipcServices?.app.readClipboard()).then(...)` — the SAFE pattern.

---

## Deployment & Build Pipeline

### Current State

| Component            | Status     | Details                                                               |
| -------------------- | ---------- | --------------------------------------------------------------------- |
| `build:web` script   | ✅ Exists  | `cross-env WEB_BUILD=1 vite build` → outputs to `out/web/`            |
| `dev:web` script     | ✅ Exists  | `cross-env WEB_BUILD=1 vite` → local dev server                       |
| SSR Dockerfile       | ✅ Exists  | Builds `apps/ssr/` (login/register pages + SEO), NOT the full web app |
| `docker-compose.yml` | ⚠️ Partial | `web` service only serves SSR app, not full RSS reader                |
| Full web app serving | ❌ Missing | No infrastructure to serve `out/web/` in production                   |
| CI/CD for web build  | ❌ Unknown | Not addressed in any plan                                             |

### Recommended Deployment Architecture

```
┌─────────────────┐     ┌──────────────────┐     ┌──────────────┐
│  Browser Client  │────►│  SSR / Web Server │────►│  API Server  │
│  (SPA from       │     │  (Fastify)        │     │  (Hono)      │
│   desktop web    │     │  - Serves SPA     │     │              │
│   build)         │     │  - SEO meta inject│     │              │
│                  │     │  - Static assets  │     │              │
└─────────────────┘     └──────────────────┘     └──────────────┘
```

The SSR app should be extended to:

1. Run `build:web` as part of its build pipeline (or consume the desktop web build output)
2. Serve `out/web/` static assets (JS/CSS/images)
3. Use the desktop web build's `index.html` as the template for all SPA routes
4. Continue providing SEO meta injection for crawlers

---

## Missing Web-Specific Concerns

| Concern                    | Status                 | Notes                                                                                                                           |
| -------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| PWA                        | ✅ Already implemented | `VitePWA` plugin in `vite.config.ts`, `LazyPWAPrompt` in `root-providers.tsx`, service worker registration in `main.tsx`        |
| Responsive layout          | ⚠️ Partial             | `useMobile()` hook exists in `@follow/components`, some components adapt. No dedicated mobile layout.                           |
| Mobile viewport            | ❌ Not addressed       | No `<meta name="viewport">` verification in plans                                                                               |
| SEO                        | ✅ SSR handles         | SSR app injects OpenGraph/meta tags for shared content URLs                                                                     |
| Accessibility              | ❌ Not addressed       | No plans mention keyboard navigation, screen reader support, etc.                                                               |
| CORS configuration         | ⚠️ Flagged by Area 1   | `docker-compose.yml` already includes `CORS_ORIGIN` and `AUTH_TRUSTED_ORIGINS` for web origin. Server-side verification needed. |
| Cookie policy (`SameSite`) | ⚠️ Flagged by Area 1   | `better-auth.session_token` cookie must be `SameSite=None; Secure` for cross-origin web app. Server verification needed.        |

---

## Crash Risk Audit

### All unguarded `window.electron` accesses

| File                                                       | Line  | Pattern                                                               | Safe?                                                                                                                                             |
| ---------------------------------------------------------- | ----- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lib/native-menu.ts`                                       | 11    | `if (!window.electron) throw new Error(...)`                          | ❌ Throws on web if called. Callers are guarded by `IN_ELECTRON && getOS() === "macOS"` in `atoms/context-menu.ts`. Safe in practice but fragile. |
| `lib/native-menu.ts`                                       | 12    | `window.electron.ipcRenderer.on(...)`                                 | ❌ Direct access, would crash. Only reached if line 11 didn't throw.                                                                              |
| `lib/client.ts`                                            | 6     | `window.electron?.ipcRenderer`                                        | ✅ Optional chaining.                                                                                                                             |
| `components/ui/background/WindowUnderBlur.tsx`             | 34,37 | `if (!window.electron)` guard + `window.electron.process.platform`    | ✅ Guarded. Also, `SYSTEM_CAN_UNDER_BLUR_WINDOW` is `false` on web (defined as `globalThis?.window?.electron`), so the component exports `Noop`.  |
| `hooks/common/useLoginModal.tsx`                           | 15    | `window.electron ? "app" : "browser"`                                 | ✅ Falsy check, safe.                                                                                                                             |
| `modules/user/ProfileButton.tsx`                           | 190   | `!window.electron && (...)`                                           | ✅ Falsy check, safe.                                                                                                                             |
| `modules/integration/url-scheme-handler.ts`                | 70    | `if (window.electron && ipcServices)`                                 | ✅ Guarded.                                                                                                                                       |
| `modules/subscription-column/SubscriptionColumnHeader.tsx` | 32    | `!window.electron \|\| window.electron.process.platform !== "darwin"` | ✅ Short-circuit evaluation: `!window.electron` is `true` on web, so `window.electron.process.platform` is never evaluated.                       |

### All `.then()` on `ipcServices?.` chains (crash pattern)

| File                                             | Line | Safe on Web?        | Why                                                                |
| ------------------------------------------------ | ---- | ------------------- | ------------------------------------------------------------------ |
| `providers/setting-sync.tsx`                     | 28   | ❌ CRASH            | No guard, renders at startup                                       |
| `providers/setting-sync.tsx`                     | 44   | ❌ CRASH            | No guard, renders at startup                                       |
| `modules/settings/tabs/general.tsx`              | 60   | ❌ CRASH            | No guard, renders when tab opened                                  |
| `modules/settings/tabs/notifications.tsx`        | 31   | ❌ CRASH            | No guard, renders when tab opened                                  |
| `modules/panel/cmdn.tsx`                         | 35   | ❌ CRASH            | No guard, renders when Quick Add opened                            |
| `modules/settings/tabs/integration/index.tsx`    | 50   | ⚠️ Conditional      | Only crashes if `vaultPath` is set                                 |
| `hooks/biz/useProxySetting.ts`                   | 10   | ✅ Safe (currently) | `useProxyValue()` only called from `IN_ELECTRON`-guarded component |
| `hooks/common/useSyncTheme.ts`                   | 18   | ✅ Safe             | `useSyncThemeElectron` never used on web (line 32 switches)        |
| `components/ui/code-highlighter/shiki/Shiki.tsx` | 60   | ✅ Safe             | Guarded by `!ELECTRON_BUILD` return on line 46                     |
| `modules/panel/cmdf.tsx`                         | 31   | ✅ Safe             | Wrapped in `Promise.resolve()` — **this is the correct pattern**   |
| `modules/panel/cmdf.tsx`                         | 79   | ✅ Safe             | Wrapped in `Promise.resolve()`                                     |

---

## Summary of Required Revisions

### Must Fix Before Implementation

1. **Area 1**: Fix `setting-sync.tsx` lines 28 and 44 — app startup crash. Audit all providers for `.then()` pattern.
2. **Area 2**: Fix `general.tsx:60`, `notifications.tsx:31` — settings tab crashes. Fix `useProxySetting.ts:10` defensively.
3. **Area 3**: **Do NOT directly modify shared files**. The `IN_ELECTRON` ternaries already work correctly for both Electron and web builds. Only fix actual bugs (the readability fallback removal is fine; label/ViewTag changes are unnecessary).
4. **Cross-area**: Add a deployment plan — how will the full web app (from `build:web`) be served? Extend the SSR app or create new infrastructure.
5. **All areas**: Establish the `Promise.resolve()` wrapping pattern as a mandatory coding standard for all `ipcServices?.` calls that chain `.then()`.

### Nice to Have

6. Area 2's Web Push notification feature (depends on backend VAPID support — fine to defer).
7. Area 2's "Renderer" → "Web" label change in `about.tsx` (cosmetic).
8. Mobile-responsive layout improvements.
