# Folo Desktop Renderer Architecture Report

## A. Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                        apps/desktop                                  │
│  ┌──────────────┐    ┌──────────────────────────────────────────┐    │
│  │  Main Process │◄──►│         Renderer Process                │    │
│  │  (Electron)   │IPC │  ┌─────────────────────────────────┐    │    │
│  │               │    │  │  main.tsx (entry)                │    │    │
│  │  ipcServices: │    │  │  ├── router.tsx / router.web.tsx │    │    │
│  │  - app        │    │  │  ├── App.tsx (RootProviders)     │    │    │
│  │  - auth       │    │  │  ├── pages/ (file-based routing) │    │    │
│  │  - menu       │    │  │  ├── modules/ (feature modules)  │    │    │
│  │  - setting    │    │  │  ├── atoms/ (Jotai state)        │    │    │
│  │  - dock       │    │  │  ├── queries/ (React Query)      │    │    │
│  │  - cli        │    │  │  ├── lib/ (utilities)            │    │    │
│  │  - reader     │    │  │  ├── providers/ (React context)  │    │    │
│  │  - debug      │    │  │  ├── hooks/ (custom hooks)       │    │    │
│  │  - integration│    │  │  ├── store/ (local stores)       │    │    │
│  │               │    │  │  └── components/ (UI library)    │    │    │
│  └──────────────┘    │  └─────────────────────────────────┘    │    │
│                       └──────────────────────────────────────────┘    │
│  ┌──────────────────────────────────────────────────────────────┐    │
│  │              packages/internal/* (shared)                     │    │
│  │  @follow/shared   @follow/components   @follow/store          │    │
│  │  @follow/hooks    @follow/utils        @follow/database       │    │
│  │  @follow/models   @follow/constants    @follow/tracker        │    │
│  └──────────────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────────────┘
```

**Key facts:**

- **928 TS/TSX files** in `apps/desktop/layer/renderer/src/`
- **Routing**: File-based routing via `vite-plugin-route-builder` → `generated-routes`. Uses React Router v7. Two router files: `router.tsx` (Electron: HashRouter) and `router.web.tsx` (Browser: BrowserRouter). Already has platform switching!
- **State management**: **Jotai** (atoms/) + **React Query** (queries/) + **@follow/store** (Zustand-based shared stores)
- **API client**: `@follow-app/client-sdk` (FollowClient) with request/response interceptors in `lib/api-client.ts`
- **UI library**: `@follow/components` (shared component library, shadcn-based) + local `components/ui/` extensions
- **i18n**: i18next with locale JSON files, language loading via `lib/load-language.ts`
- **Database**: IndexedDB via `@follow/database` (drizzle-orm + wa-sqlite/sqlocal) — fully web-compatible, no Electron dependency
- **Auth**: BetterAuth via `@follow/shared/auth`, with Electron-specific session token management via localStorage

## B. Electron Coupling Points

### B1. Hard Coupling (directly imports electron types/APIs) — 2 files

| File                 | What it does                                                                                                                                   |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `lib/client.ts`      | Creates `ipcServices` proxy via `electron-ipc-decorator/client` using `window.electron.ipcRenderer`. **This is THE central bridge.**           |
| `lib/native-menu.ts` | Imports `MenuItemConstructorOptions` from `"electron"` (type-only), uses `window.electron.ipcRenderer.on("menu-click")` and `ipcServices.menu` |

### B2. Soft Coupling (uses ipcServices bridge) — 25 files

These all import `ipcServices` from `~/lib/client` and call various IPC methods:

| Category          | Files                                                                                                                                                                         | IPC Methods Used                                                                                                                                                                                                                               |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **App lifecycle** | `App.tsx`, `modules/app/Titlebar.tsx`                                                                                                                                         | `app.readyToShowMainWindow()`, `app.windowAction()`                                                                                                                                                                                            |
| **Auth**          | `queries/auth.ts`, `modules/auth/Form.tsx`                                                                                                                                    | `auth.sessionChanged()`, `auth.signOut()`, `auth.signInWithCredential()`, `auth.signUpWithCredential()`, `auth.verifyTotp()`                                                                                                                   |
| **Settings**      | `modules/settings/tabs/general.tsx`, `hooks/common/useSyncTheme.ts`, `hooks/biz/useTraySetting.ts`, `hooks/biz/useProxySetting.ts`, `modules/settings/tabs/notifications.tsx` | `setting.setLoginItemSettings()`, `setting.getLoginItemSettings()`, `setting.getAppearance()`, `setting.setAppearance()`, `setting.setMinimizeToTray()`, `setting.getProxyConfig()`, `setting.setProxyConfig()`, `setting.getMessagingToken()` |
| **Data/Cache**    | `modules/settings/tabs/data-control.tsx`, `modules/settings/tabs/about.tsx`                                                                                                   | `app.revealLogFile()`, `app.openCacheFolder()`, `app.clearCache()`, `app.getCacheSize()`, `app.getCacheLimit()`, `app.limitCacheSize()`, `app.getAppVersion()`, `app.checkForUpdates()`                                                        |
| **CLI**           | `modules/settings/tabs/cli.tsx`                                                                                                                                               | `cli.getInstallStatus()`, `cli.installCli()`, `cli.uninstallCli()`                                                                                                                                                                             |
| **Content**       | `components/ui/code-highlighter/shiki/Shiki.tsx`, `components/ui/media/PreviewMediaContent.tsx`, `hooks/biz/useEntryActions.tsx`                                              | `reader.detectCodeStringLanguage()`, `reader.readability()`, `app.download()`                                                                                                                                                                  |
| **Context menu**  | `atoms/context-menu.ts`                                                                                                                                                       | `debug.inspectElement()`                                                                                                                                                                                                                       |
| **Dock badge**    | `providers/setting-sync.tsx`                                                                                                                                                  | `dock.pollingUpdateUnreadCount()`, `dock.cancelPollingUpdateUnreadCount()`, `dock.setDockBadge()`                                                                                                                                              |
| **Share**         | `components/common/SharePanel.tsx`                                                                                                                                            | `menu.showShareMenu()`                                                                                                                                                                                                                         |
| **Export**        | `lib/export.ts`                                                                                                                                                               | `app.exportCurrentPageAsPdf()`                                                                                                                                                                                                                 |
| **Language**      | `lib/load-language.ts`                                                                                                                                                        | `app.switchAppLocale()`, `app.resolveAppAsarPath()`                                                                                                                                                                                            |
| **Integration**   | `modules/integration/fetch-adapter.ts`, `modules/integration/url-scheme-handler.ts`                                                                                           | `integration.customFetch()`, `integration.openURLScheme()`                                                                                                                                                                                     |
| **Quick add**     | `modules/panel/cmdn.tsx`                                                                                                                                                      | `app.readClipboard()`                                                                                                                                                                                                                          |

### B3. Environment Checks (IN_ELECTRON / ELECTRON_BUILD guards) — 35+ files

**Critical pattern files (conditional logic, not just hiding UI):**

- `router.tsx` / `router.web.tsx` — HashRouter vs BrowserRouter
- `main.tsx` — OS-specific CSS vars, global shortcuts registration
- `lib/api-client.ts` — Auth token injection via Cookie header (Electron) vs browser cookie
- `lib/auth.ts` — Same auth token injection pattern
- `queries/auth.ts` — Session refresh and sign-out flow differences
- `modules/auth/Form.tsx` — Password requirement, credential flow via IPC vs web auth
- `hooks/common/useSyncTheme.ts` — Electron reads theme from IPC, web reads from media query
- `providers/invalidate-query-provider.tsx` — ElectronCloseEvent vs visibilitychange
- `modules/entry-content/components/SourceContentView.tsx` — `<webview>` vs `<iframe>`

**UI conditional rendering (hide/show based on platform):**

- `App.tsx` — Titlebar/drag region
- `providers/root-providers.tsx` — PWA prompt (web only), React Query devtools (web only)
- `modules/settings/tabs/general.tsx` — Launch at login, minimize to tray, proxy (Electron-only)
- `modules/settings/tabs/about.tsx` — Check for updates (Electron-only)
- `modules/settings/tabs/data-control.tsx` — Cache management differs
- `modules/settings/tabs/cli.tsx` — Entirely Electron-only (returns null on web)
- `modules/subscription-column/SubscriptionColumnHeader.tsx` — macOS traffic light spacing
- `modules/app-layout/MainDestopLayout.tsx` — CmdF (Electron-only)
- `components/ui/modal/stacked/modal.tsx` — Drag bar
- `components/ui/media/PreviewMediaContent.tsx` — Download button
- `hooks/biz/useEntryActions.tsx` — BitTorrent download action
- `hooks/biz/useFeedActions.tsx` — "Open in browser" vs "Open in new tab" wording

### B4. Bridge/Abstraction Layer Analysis

**`@follow/shared/bridge.ts`** — The **RenderGlobalContext** system:

- Defines a `registerGlobalContext()` function that attaches methods to `globalThis.__follow`
- The main process calls into the renderer via `callWindowExpose(window)` which uses `webContents.executeJavaScript()`
- The renderer-side `ExtensionExposeProvider` registers callbacks (navigate, settings, follow, profile, etc.)
- This is a **main→renderer** bridge (main process calling renderer functions), NOT renderer→main

**`lib/client.ts`** — The **renderer→main** bridge:

- Uses `electron-ipc-decorator` to create a typed proxy over `window.electron.ipcRenderer`
- All IPC calls go through `ipcServices` — this is the single chokepoint
- Already uses optional chaining (`ipcServices?.method()`) everywhere, meaning **null ipcServices is already handled gracefully**

**Key insight**: The codebase is already partially web-ready. The `ipcServices` proxy returns `undefined` when `window.electron` is absent, and almost all call sites use optional chaining. The `IN_ELECTRON` guards provide additional safety.

## C. Shared Packages Analysis

| Package              | Web-Safe?     | Notes                                                                                          |
| -------------------- | ------------- | ---------------------------------------------------------------------------------------------- |
| `@follow/components` | ✅ Yes        | Pure React components (shadcn-based). 2 files reference `electron` but only for type detection |
| `@follow/store`      | ✅ Yes        | Zustand-based stores, no Electron dependency at all                                            |
| `@follow/database`   | ✅ Yes        | Uses drizzle-orm + wa-sqlite + sqlocal (IndexedDB). Fully browser-compatible                   |
| `@follow/models`     | ✅ Yes        | Pure TypeScript types/interfaces                                                               |
| `@follow/constants`  | ✅ Yes        | Pure constants                                                                                 |
| `@follow/types`      | ✅ Yes        | Pure TypeScript types                                                                          |
| `@follow/utils`      | ✅ Yes        | Has `environment.ts` for detection but no hard electron deps                                   |
| `@follow/hooks`      | ⚠️ Mostly     | `internal/for-theme.ts` checks `window.electron` — trivial to make safe                        |
| `@follow/shared`     | ⚠️ Needs work | Contains `bridge.ts`, `electron.ts`, `event.ts`, `constants.ts` — designed for multi-platform  |
| `@follow/tracker`    | ✅ Yes        | One `electron` string reference (build type label)                                             |
| `@follow/logger`     | ✅ Yes        | Pure logging utility                                                                           |
| `@follow/atoms`      | ✅ Yes        | Pure Jotai atoms                                                                               |

## D. Proposed 3-Area Split

### Area 1: Core Platform Abstraction Layer (Foundation) — ~30 files

Create web app shell, platform abstraction, routing, auth, and API client adaptation.

### Area 2: UI Components, Settings & Desktop-Specific Features — ~120 files

Adapt all UI components, settings panels, and desktop-specific features for web.

### Area 3: Content Rendering, Feed/Entry Modules & Feature Modules — ~500+ files

Adapt core RSS reader functionality — entry list, entry content, subscription column, discover, AI modules.

## E. Critical Path & Dependencies

```
Phase 0 (Prerequisite — Area 1 must START first):
  ├── Define PlatformService interface
  ├── Create WebPlatformService stub
  ├── Create web entry point (main.web.tsx)
  └── Set up web build config (vite.config.web.ts)

Phase 1 (Parallel after interface is defined):
  ├── Area 1: Implement auth flow, API client, router ← BLOCKING
  ├── Area 2: Start settings adaptation (can stub ipcServices)
  └── Area 3: Start content modules (most need no changes)

Phase 2 (After Area 1 auth works):
  ├── Area 2: Wire up web notifications, context menus
  └── Area 3: Wire up readability, entry actions

Phase 3 (Integration):
  └── All areas: Integration testing, responsive layout
```

**Existing advantages (already web-ready):**

- `ipcServices?.` optional chaining means most code won't crash when Electron is absent
- `router.web.tsx` already exists with BrowserRouter
- `IN_ELECTRON` / `ELECTRON_BUILD` / `WEB_BUILD` constants already toggle behavior
- `@follow/database` is fully IndexedDB-based (wa-sqlite)
- The existing `build:web` script (`cross-env WEB_BUILD=1 vite build`) already builds a web version!
- `SourceContentView.tsx` already switches `<webview>` → `<iframe>` based on `IN_ELECTRON`
