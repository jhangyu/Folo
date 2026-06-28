# Area 1: Core Platform Abstraction Layer — Execution Plan

## 1. Overview

Area 1 is the foundation layer that all other areas depend on. It owns:

- The IPC bridge (`lib/client.ts`) — the single chokepoint through which ALL Electron capabilities flow
- Auth token management and injection (`lib/client-session.ts`, `lib/api-client.ts`, `lib/auth.ts`)
- Routing strategy (`router.tsx` / `router.web.tsx`)
- App entry point (`main.tsx`)
- Initialization pipeline (`initialize/`)
- Key providers and hooks with platform branches

**Critical finding after reading every assigned file**: The codebase is already significantly web-ready. The existing `build:web` script (`cross-env WEB_BUILD=1 vite build`) in `apps/desktop/package.json` already produces a web build. The Vite config at `vite.config.ts` defines `ELECTRON: "false"` for web builds, and the platform-specific import plugin (`plugins/vite/specific-import.ts`) already resolves `.web.tsx/ts` variants over base files.

The actual work in this area is:

1. Create `lib/native-menu.web.ts` stub (bundle safety, LOW risk)
2. Define a formal `PlatformService` interface as documentation-only
3. Confirm/document the auth migration path
4. Document the deployment strategy for the extracted web app

---

## 1a. Reviewer Dispute Resolution: `.then()` on `ipcServices?.method()`

**Ruling: Reviewer-1 is correct. No crash occurs.**

The relevant code (`providers/setting-sync.tsx` lines 28 and 44):

```ts
// line 28
ipcServices?.dock.cancelPollingUpdateUnreadCount().then(() => {
  ipcServices?.dock.setDockBadge(0)
})

// line 44
ipcServices?.dock.setDockBadge(unreadCount).then(() => {
  prevCount.current = unreadCount
})
```

**Why no crash**: ECMAScript's Optional Chaining operator (`?.`) short-circuits the **entire** member expression chain to its right when the left side is `null` or `undefined`. Per the spec, `a?.b.c().then(cb)` is evaluated as:

```
a == null ? undefined : a.b.c().then(cb)
```

When `ipcServices = null`, the `?.` triggers and the expression evaluates to `undefined` — `.dock`, `.cancelPollingUpdateUnreadCount()`, and `.then(callback)` are **never evaluated**.

The crash pattern Reviewer-2 may have been thinking of only occurs when parentheses break the chain:

```ts
// CRASHES — parentheses separate the optional chain from .then()
;(ipcServices?.dock).cancelPollingUpdateUnreadCount().then(cb)
// ipcServices?.dock returns undefined, then .cancelPollingUpdateUnreadCount() throws
```

The actual code has no parentheses breaking the chain. Both lines 28 and 44 in `setting-sync.tsx` are safe on web.

**Verification** (JavaScript spec behavior, no code change needed):

```js
const x = null
x?.foo
  .bar()
  .baz()(
    // → undefined, no exception
    x?.foo,
  )
  .bar() // → TypeError: Cannot read properties of undefined
```

**Conclusion**: No fixes required in `providers/setting-sync.tsx`. The existing null-safe pattern is correct throughout the codebase.

---

## 2. PlatformService Interface Design

### 2.1 Current `ipcServices` Behavior on Web

File: `lib/client.ts` (lines 1–7):

```ts
import type { IpcServices } from "@follow/electron-main"
import type { IpcRenderer } from "electron"
import { createIpcProxy } from "electron-ipc-decorator/client"

export const ipcServices = createIpcProxy<IpcServices>(
  window.electron?.ipcRenderer as unknown as IpcRenderer,
)
```

When `window.electron` is absent (web):

- `window.electron?.ipcRenderer` = `undefined`
- `createIpcProxy(undefined)` returns `null` (confirmed by the architecture report: "null ipcServices is already handled gracefully")
- `ipcServices` = `null`
- Every call site uses `ipcServices?.method()` optional chaining → silently returns `undefined`

**Implication**: `ipcServices = null` is already the web behavior. No crash occurs.

### 2.2 Proposed Formal Interface (Documentation-Only)

The existing `ipcServices = null` with `?.` optional chaining **is** the web abstraction — it already works. There are 25+ call sites and rewiring them to a new interface buys nothing at runtime.

Create `lib/platform-service.ts` as a type-only documentation artifact — a comment-heavy type file that describes what each service does on each platform. No runtime implementation. No new call sites to update.

```typescript
// lib/platform-service.ts

/** App lifecycle and system operations */
export interface IAppService {
  getAppVersion(): Promise<string>
  checkForUpdates(): Promise<{ hasUpdate: boolean; error?: string }>
  switchAppLocale(lang: string): Promise<void> // Web: no-op (locale doesn't need native sync)
  rendererUpdateReload(): Promise<void> // Web: no-op
  openExternal(url: string): Promise<void> // Web: window.open()
  windowAction(input: WindowActionInput): Promise<void> // Web: no-op (no native title bar)
  quitAndInstall(): Promise<void> // Web: no-op
  readClipboard(): Promise<string> // Web: navigator.clipboard.readText()
  search(input: SearchInput): Promise<Electron.Result | null> // Web: no-op (browser has built-in search)
  clearSearch(): Promise<void> // Web: no-op
  download(url: string): Promise<void> // Web: browser download via <a download>
  exportCurrentPageAsPdf(input: { defaultPath?: string }): Promise<string | null> // Web: window.print()
  getAppPath(): Promise<string> // Web: no-op (returns empty)
  resolveAppAsarPath(input: string): Promise<string> // Web: returns path as-is
  readyToShowMainWindow(): Promise<void> // Web: no-op
  openCacheFolder(): Promise<void> // Web: no-op
  getCacheLimit(): Promise<number> // Web: returns 0
  clearCache(): Promise<void> // Web: browser cache API
  limitCacheSize(input: number): Promise<void> // Web: no-op
  revealLogFile(): Promise<void> // Web: no-op
  getCacheSize(): Promise<number> // Web: returns 0
  selectDirectory(): Promise<string | null> // Web: no-op (returns null)
  checkPathExists(input: string): Promise<boolean> // Web: no-op (returns false)
}

/** Authentication with the backend */
export interface IAuthService {
  sessionChanged(preferredToken?: string): Promise<void> // Web: no-op (browser handles cookies)
  signOut(): Promise<void> // Web: no-op (handled by signOutFn)
  signOutRemote(token?: string): Promise<void> // Web: no-op
  verifyTotp(payload: TotpPayload): Promise<AuthResult> // Web: use better-auth client directly
  signInWithCredential(payload: CredentialPayload): Promise<AuthResult> // Web: use better-auth client
  signUpWithCredential(payload: SignUpPayload): Promise<AuthResult> // Web: use better-auth client
  setSessionToken(token: string): Promise<void> // Web: no-op (browser cookies used)
}

/** CLI tool integration */
export interface ICliService {
  getInstallStatus(): Promise<CliInstallStatus> // Web: not applicable
  installCli(preferredToken?: string): Promise<{ success: boolean; error?: string }>
  uninstallCli(): Promise<{ success: boolean; error?: string }>
}

/** DevTools */
export interface IDebugService {
  inspectElement(input: { x: number; y: number }): Promise<void> // Web: no-op
}

/** macOS Dock badge */
export interface IDockService {
  pollingUpdateUnreadCount(): Promise<void> // Web: no-op
  cancelPollingUpdateUnreadCount(): Promise<void> // Web: no-op
  updateUnreadCount(): Promise<void> // Web: no-op
  setDockBadge(count: number): Promise<void> // Web: update document.title with count
}

/** Native context menus and dialogs */
export interface IMenuService {
  showContextMenu(input: { items: MenuItem[] }): Promise<void>
  showConfirmDialog(input: ConfirmDialogInput): Promise<boolean> // Web: window.confirm()
  showShareMenu(input: string): Promise<void> // Web: Web Share API
}

/** Content reading/TTS/language detection */
export interface IReaderService {
  readability(input: { url: string; html?: string }): Promise<ReadabilityResult | null>
  tts(input: TtsInput): Promise<string | null>
  getVoices(): Promise<TtsVoice[]>
  detectCodeStringLanguage(input: { codeString: string }): Promise<ModelResult | undefined>
}

/** System/UI settings */
export interface ISettingService {
  getLoginItemSettings(): Promise<LoginItemSettings> // Web: no-op
  setLoginItemSettings(input: LoginItemSettingsInput): Promise<void> // Web: no-op
  openSettingWindow(): Promise<void> // Web: navigate to /settings
  getSystemFonts(): Promise<string[]> // Web: return [] (no system font access)
  getAppearance(): Promise<"light" | "dark" | "system"> // Web: read from localStorage or prefers-color-scheme
  setAppearance(appearance: "light" | "dark" | "system"): Promise<void> // Web: localStorage
  getMinimizeToTray(): Promise<boolean> // Web: no-op
  setMinimizeToTray(minimize: boolean): Promise<void> // Web: no-op
  getProxyConfig(): Promise<string | undefined> // Web: no-op
  setProxyConfig(config: string): Promise<void> // Web: no-op
  getMessagingToken(): Promise<string | null> // Web: no-op
}

/** Third-party integrations */
export interface IIntegrationService {
  saveToObsidian(input: ObsidianInput): Promise<{ success: boolean; error?: string }>
  saveToEagle(input: EagleInput): Promise<any>
  setEagleContextMenuEnabled(input: { enabled: boolean }): Promise<void>
  loginToQBittorrent(input: QBittorrentLoginInput): Promise<string | undefined>
  addMagnet(input: AddMagnetInput): Promise<string | undefined>
  customFetch(input: CustomFetchInput): Promise<CustomFetchResult> // Web: use fetch() directly
  openURLScheme(scheme: string): Promise<{ success: boolean }> // Web: window.open()
}

export interface IPlatformService {
  app: IAppService
  auth: IAuthService
  cli: ICliService
  debug: IDebugService
  dock: IDockService
  menu: IMenuService
  reader: IReaderService
  setting: ISettingService
  integration: IIntegrationService
}
```

### 2.3 Service Groups by Web Behavior

| Group         | Electron Behavior                  | Web Behavior                                      | Action Needed                                                   |
| ------------- | ---------------------------------- | ------------------------------------------------- | --------------------------------------------------------------- |
| `app`         | Full native OS integration         | Most are no-ops; `openExternal` → `window.open()` | `export.ts` already handles; `load-language.ts` already handles |
| `auth`        | IPC credential flow + session sync | Browser cookies + better-auth client              | Already guarded by `IN_ELECTRON`                                |
| `cli`         | npx/config management              | Not applicable                                    | Hidden on web (`cli.tsx` returns null on web)                   |
| `debug`       | DevTools IPC                       | No-op                                             | Null-safe                                                       |
| `dock`        | macOS badge + polling              | No-op (document.title update optional)            | Null-safe via `ipcServices?.dock.*`                             |
| `menu`        | Native Electron menu               | Browser contextmenu / Web Share API               | **ONE FIX needed** in `native-menu.ts`                          |
| `reader`      | Local TTS file cache, readability  | API endpoints (already exist)                     | Already handled by feature modules (Area 3)                     |
| `setting`     | nativeTheme, system fonts          | localStorage / prefers-color-scheme               | `useSyncTheme` already has web variant                          |
| `integration` | Native filesystem, local apps      | Mostly no-op or direct fetch                      | Not applicable on web                                           |

---

## 3. File-by-File Changes

### 3.1 `lib/client.ts` — THE IPC Bridge

**Lines 1–7**

**Current behavior**: Creates a typed IPC proxy. When `window.electron?.ipcRenderer` is `undefined` (web context), `createIpcProxy(undefined)` returns `null`.

**Web behavior needed**: Already works — `ipcServices = null`, all callers use `ipcServices?.method()`.

**Changes required**: None for functionality. Optional enhancement:

```diff
// lib/client.ts
  import type { IpcServices } from "@follow/electron-main"
  import type { IpcRenderer } from "electron"
  import { createIpcProxy } from "electron-ipc-decorator/client"

+ /**
+  * Typed IPC proxy to the Electron main process.
+  * Returns null in web context (no window.electron present).
+  * All call sites must use optional chaining: ipcServices?.method()
+  */
  export const ipcServices = createIpcProxy<IpcServices>(
    window.electron?.ipcRenderer as unknown as IpcRenderer,
  )
```

**Risk level**: LOW — no functional change.

---

### 3.2 `lib/client-session.ts` — Auth Token Management

**Lines 1–47**

**Current behavior**: Pure localStorage/sessionStorage key-value operations using `@follow/utils/ns` namespaced keys.

**Web behavior**: IDENTICAL. localStorage and sessionStorage are standard Web APIs.

**Changes required**: **None.**

**Risk level**: NONE.

---

### 3.3 `lib/api-client.ts` — API Client with Auth Injection

**Lines 1–77**

**Current behavior**:

- Lines 26–47: Request interceptor sets `X-Client-Id` and `X-Session-Id` headers always.
- Lines 32–38: **`if (IN_ELECTRON)` guard** — only injects Cookie header when in Electron. On web, this block is skipped entirely; the browser's native cookie jar handles authentication.
- Lines 49–77: Response interceptor handles 401. Lines 51–52: Only checks `getAuthSessionToken()` when `IN_ELECTRON`.

**Web behavior**: Already correct. Browser sends cookies automatically. The `IN_ELECTRON` guards prevent manual cookie injection on web.

**Changes required**: **None.**

**Risk level**: LOW — `IN_ELECTRON` guard already present.

---

### 3.4 `lib/auth.ts` — BetterAuth Client Setup

**Lines 1–55**

**Current behavior**:

- Lines 17–25: `fetchOptions.onRequest` callback — only injects Cookie header when `IN_ELECTRON`. On web, the browser handles cookies natively.
- Lines 32–53: Exports standard auth functions (`signIn`, `signOut`, `getSession`, etc.) from the `authClient`.

**Web behavior**: Already correct. The `IN_ELECTRON` guard at line 18 prevents cookie injection on web.

**Changes required**: **None.**

**Risk level**: LOW.

---

### 3.5 `lib/native-menu.ts` — Native Context Menus ⚠️ ONE ACTUAL FIX NEEDED

**Lines 1–54**

**Current behavior**:

- Line 1: `import type { MenuItemConstructorOptions } from "electron"` — TYPE ONLY import, stripped at compile time. Safe on web.
- Lines 10–26: `showElectronContextMenu` function:
  - **Line 12–15**: `window.electron.ipcRenderer.on("menu-click", ...)` — This is a DIRECT access to `window.electron` WITHOUT optional chaining. If called on web, this will throw: `TypeError: Cannot read properties of undefined (reading 'ipcRenderer')`.
  - Line 24: `ipcServices?.menu.showContextMenu(...)` — null-safe.

**Web behavior**: The function is exported and imported by other files (Area 2/3 callers). Although those callers should be Electron-guarded, the function itself is crash-prone if called on web.

**Changes required**: Add `IN_ELECTRON` guard at the function entry point.

```diff
// lib/native-menu.ts
+ import { IN_ELECTRON } from "@follow/shared/constants"
  import type { MenuItemConstructorOptions } from "electron"

  import { ipcServices } from "./client"

  // ... type definitions ...

  export const showElectronContextMenu = async (items: Array<ElectronMenuItem>) => {
+   if (!IN_ELECTRON || !window.electron) return
-   if (!window.electron) throw new Error("electron is not available")
    const dispose = window.electron.ipcRenderer.on(
      "menu-click",
      (_, { path }: { path: number[] }) => {
        const targetMenu = getMenuItemByPath(items, path)
        if (targetMenu && typeof targetMenu.click === "function") {
          targetMenu.click()
        } else {
          console.warn(`Menu item not found or click handler missing for path: ${path}`)
        }
      },
    )
    const itemsWithoutClick = removeClick(items)
    await ipcServices?.menu.showContextMenu({ items: itemsWithoutClick })
    dispose()
  }
```

**Alternative approach**: Create `lib/native-menu.web.ts` stub file that exports a no-op `showElectronContextMenu` — the platform-specific import plugin will use this on web builds automatically.

```typescript
// lib/native-menu.web.ts
export type { ElectronMenuItem } from "./native-menu"

export const showElectronContextMenu = async (_items: any[]) => {
  // No-op on web — browser provides native context menu
}
```

**Recommendation**: Use the `.web.ts` stub approach. It lets the web bundle tree-shake all Electron-specific code and avoids the `"electron"` type import being bundled.

**Risk level**: LOW — Both reviewers confirmed `showElectronContextMenu` is only called from `IN_ELECTRON && getOS() === "macOS"` guarded paths, so it cannot be reached on web. The stub is a **bundle optimization and safety improvement**, not a crash fix. The original plan's MEDIUM classification was overstated.

---

### 3.6 `lib/export.ts` — PDF Export

**Lines 1–93**

**Current behavior**:

- Lines 72–92: `exportPageAsPdf` already has `isElectron = IN_ELECTRON` parameter with fallback to `window.print()` on web.
- `downloadJsonFile` and `selectJsonFile` use standard DOM APIs — fully web-compatible.

**Changes required**: **None.**

**Risk level**: LOW.

---

### 3.7 `lib/load-language.ts` — i18n Language Loading

**Lines 1–107**

**Current behavior**:

- Line 32: `ipcServices?.app.switchAppLocale(lang)` — null-safe on web (no-op).
- Lines 51–75: DEV mode uses `import.meta.glob` — web-safe.
- **Line 77**: `if (ELECTRON) return` — In Electron render builds, `ELECTRON` macro is `true` (set in `vite.config.electron-render.ts`), so this exits early. In web builds, `ELECTRON` macro is `false` (set in `vite.config.ts` line 304: `ELECTRON: "false"`), so this block is skipped.
- Lines 80–86: The `IN_ELECTRON` guard at line 80 only runs in Electron to resolve ASAR paths. On web, falls through to line 84: `importFilePath = \`/locales/${lang}.js\`` — fetches from public URL.

**Web behavior**: The web path at lines 83–86 already works — loads locale bundles from `/locales/${lang}.js` served by the web server.

**Changes required**: **None.**

**Risk level**: LOW.

---

### 3.8 `lib/log.ts` — Logging

**Lines 1–13**

**Current behavior**:

- Line 4: `if (ELECTRON) log(...args)` — `ELECTRON` macro is `false` in web builds, so `log()` (the Electron IPC logger) is never called. Falls through to `console.info(...)`.

**Changes required**: **None.**

**Risk level**: NONE.

---

### 3.9 `main.tsx` — App Entry Point

**Lines 1–62**

**Current behavior**:

- Lines 4–5: Imports `IN_ELECTRON`, `WEB_BUILD`.
- Line 27: `if (navigator.serviceWorker && WEB_BUILD)` — `WEB_BUILD = !ELECTRON = true` on web. Service worker registration works.
- Lines 40–55: `if (IN_ELECTRON)` guard for OS-specific CSS vars. On web (`IN_ELECTRON = false`), the `else` branch runs `registerAppGlobalShortcuts()`.
- Lines 23–25: Context providers set up: `authClientContext`, `queryClientContext`, `apiContext`.

**Web behavior**: Already fully correct. No crash risks.

**Changes required**: **None.** The existing `main.tsx` already handles web via `IN_ELECTRON` guards.

**Note on platform-specific plugin**: When the Vite web build runs with `createPlatformSpecificImportPlugin("web")`, `import { router } from "./router"` resolves to `router.web.tsx` (the plugin finds `./router.web.tsx` and prefers it). This is automatic.

**Risk level**: LOW.

---

### 3.10 `router.tsx` — Routing (Electron Version)

**Lines 1–27**

**Current behavior**:

- Lines 13: `const routerCreator = IN_ELECTRON || isDebugProxyRuntime ? createHashRouter : createBrowserRouter` — already handles web fallback.
- Uses `Component: App` (eager loading).

**Changes required**: **None.** The platform-specific import plugin will use `router.web.tsx` for web builds instead.

**Risk level**: NONE.

---

### 3.11 `router.web.tsx` — Routing (Web Version)

**Lines 1–26**

**Current behavior**:

- Line 13: Same `routerCreator` logic. Since `IN_ELECTRON = false` on web, uses `createBrowserRouter`.
- Uses `lazy: () => import("./App")` — lazy loading for better web performance.

**Changes required**: **None.**

**Risk level**: NONE.

---

### 3.12 `App.tsx` — Root App Component

**Lines 1–87**

**Current behavior**:

- Lines 19–32: Titlebar and drag region — wrapped in `{IN_ELECTRON && ...}`. Hidden on web.
- Line 46: `ipcServices?.app.readyToShowMainWindow()` — null-safe on web (no-op).

**Changes required**: **None.**

**Risk level**: LOW.

---

### 3.13 `queries/auth.ts` — Auth Queries and Sign-Out

**Lines 1–200**

**Current behavior**:

- Lines 28–30: `refreshAuthSessionCookie` — guards with `IN_ELECTRON && !getAuthSessionToken()` check. On web, `IN_ELECTRON = false`, so always proceeds to refresh the better-auth session cookie.
- Lines 156–161: `handleSessionChanges()` — calls `ipcServices?.auth.sessionChanged()` (null-safe on web).
- Lines 163–189: `signOut()` — Lines 176–188 have explicit `if (IN_ELECTRON)` / `else` branches:
  - **Electron**: Calls `ipcServices?.auth.signOut()` and `signOutRemote()` (to sync CLI)
  - **Web**: `await signOutFn()` (calls better-auth signout endpoint)

**Web behavior**: Already correct. The `else` branch at line 183 handles web sign-out properly.

**Changes required**: **None.**

**Risk level**: LOW.

---

### 3.14 `providers/root-providers.tsx` — Root Providers

**Lines 1–105**

**Current behavior**:

- Line 67: `{!IN_ELECTRON && <LazyPWAPrompt />}` — PWA prompt shown on web only.
- Lines 82–86: `!IN_ELECTRON && <ReactQueryDevtools />` — DevTools shown on web only in dev mode.

**Changes required**: **None.**

**Risk level**: LOW.

---

### 3.15 `providers/invalidate-query-provider.tsx` — Query Invalidation

**Lines 1–108**

**Current behavior**:

- Lines 27–71: `InvalidateQueryProviderElectron` — listens for `ElectronCloseEvent` / `ElectronShowEvent`.
- Lines 77–103: `InvalidateQueryProviderWebApp` — uses `usePageVisibility` for visibility changes.
- Line 105: `export const InvalidateQueryProvider = IN_ELECTRON ? InvalidateQueryProviderElectron : InvalidateQueryProviderWebApp`

**Web behavior**: `InvalidateQueryProviderWebApp` is used. Already correct.

**Changes required**: **None.**

**Risk level**: NONE.

---

### 3.16 `providers/extension-expose-provider.tsx` — Bridge Registration

**Lines 1–158**

**Current behavior**:

- Lines 33–149: `ExtensionExposeProvider` registers global context via `registerGlobalContext()`.
- Lines 151–157: `useBindElectronBridge` registers `setWindowState` — this is Electron window state management.
- On web, `registerGlobalContext({ setWindowState })` is called but `setWindowState` is never invoked by main (no Electron process).

**Web behavior**: No crash. `registerGlobalContext` is a safe `globalThis.__follow` assignment. `setWindowState` is just a function reference stored but never called from outside.

**Changes required**: **None.**

**Risk level**: LOW.

---

### 3.17 `providers/setting-sync.tsx` — Settings Synchronization

**Lines 1–133**

**Current behavior**:

- Lines 25–47: `useUpdateDockBadge` — calls `ipcServices?.dock.pollingUpdateUnreadCount()`, `ipcServices?.dock.cancelPollingUpdateUnreadCount()`, `ipcServices?.dock.setDockBadge()`. All null-safe via optional chaining.
- The rest of the file (font, language, motion) is web-safe.

**Changes required**: **None.**

**Risk level**: LOW.

---

### 3.18 `hooks/common/useSyncTheme.ts` — Theme Synchronization

**Lines 1–47**

**Current behavior**:

- Lines 13–29: `useSyncThemeElectron` — calls `ipcServices?.setting.getAppearance()`. Only used in Electron.
- Lines 32: `export const useSyncTheme = IN_ELECTRON ? useSyncThemeElectron : useSyncThemeWebApp` — already exports web variant.
- Lines 34–46: `useSetTheme` — calls `ipcServices?.setting.setAppearance()` (null-safe) on Electron path only.

**Changes required**: **None.**

**Risk level**: NONE.

---

### 3.19 `hooks/common/useLoginModal.tsx` — Login Modal

**Lines 1–19**

**Current behavior**:

- Line 15: `runtime={window.electron ? "app" : "browser"}` — correctly sets runtime.

**Changes required**: **None.**

**Risk level**: NONE.

---

### 3.20 `modules/auth/Form.tsx` — Auth Forms

**Lines 1–554**

**Current behavior**:

- Lines 31–33: `formSchema` — `IN_ELECTRON` affects password validation (web allows optional password for magic link).
- Lines 165–178: Non-Electron magic link flow.
- Lines 180–193: Explicit `IN_ELECTRON` branch — Electron uses `getElectronAuthService()` IPC, web uses `loginHandler("credential")`.
- Lines 214–223, 232–238: `IN_ELECTRON` token extraction after auth.
- Lines 344–351: `registerFormSchema` — `IN_ELECTRON` affects password requirements.
- Lines 395–421: Register form — `IN_ELECTRON` uses IPC, web uses `signUp.email()`.

**Web behavior**: All web branches already present. The web path uses standard better-auth client.

**Changes required**: **None.**

**Risk level**: LOW.

---

### 3.21 `modules/auth/LoginModalContent.tsx` — Login Modal UI

**Lines 1–336**

**Current behavior**:

- Line 159: `{!IN_ELECTRON && <button onClick={modal.dismiss}/>}` — close button shown on web.
- `loginHandler` handles both web and Electron paths.

**Changes required**: **None.**

**Risk level**: LOW.

---

### 3.22 `modules/auth/TokenModal.tsx` — One-Time Token Auth

**Lines 1–99**

**Current behavior**: Uses `oneTimeToken.apply()` and `handleSessionChanges()`. Both are web-safe.

**Changes required**: **None.**

**Risk level**: LOW.

---

### 3.23 `initialize/index.ts` — App Initialization

**Lines 1–122**

**Current behavior**:

- Lines 64–74: `registerGlobalContext({ onWindowClose, onWindowShow })` — these dispatch `ElectronCloseEvent` / `ElectronShowEvent`. On web, these are registered but Electron main never calls them (no IPC channel). The `InvalidateQueryProviderWebApp` (the web variant) doesn't use these events anyway.
- Line 107: `tracker.appInit({ electron: IN_ELECTRON })` — correctly sends `electron: false` on web.

**Changes required**: **None.**

**Risk level**: LOW.

---

### 3.24 `constants/` — App Constants

**Files: `app.tsx`, `copy.ts`, `dom.ts`, `env.ts`, `hotkeys.ts`, `index.ts`, `ui.ts`**

**Current behavior**: Pure constants using `@follow/utils/ns`, `@follow/shared/env.desktop`, etc.

- `constants/env.ts` line 1: `export const WEB_URL = env.VITE_WEB_URL` — web-safe.
- `constants/app.tsx` line 6: `export const QUERY_PERSIST_KEY = getStorageNS(...)` — web-safe.

**Changes required**: **None.**

**Risk level**: NONE.

---

### 3.25 `global.d.ts` — Global Type Declarations

**Lines 1–54**

**Current behavior**: Declares `ELECTRON: boolean` global (value supplied by Vite `define`). On web build, `ELECTRON = false`.

**Changes required**: **None.**

**Risk level**: NONE.

---

### 3.26 `env.d.ts` — Environment Type Declarations

**Lines 1–5**

**Current behavior**: Declares Vite-injected compile-time constants (`APP_VERSION`, `APP_NAME`, etc.). All defined in `vite.config.ts` > `viteRenderBaseConfig.define`.

**Changes required**: **None.**

**Risk level**: NONE.

---

## 4. New Files to Create

### 4.1 `lib/native-menu.web.ts` — Web Stub for Context Menus (REQUIRED)

```typescript
// lib/native-menu.web.ts
// Web stub: browser provides native context menus via the contextmenu event.
// The Electron-specific showElectronContextMenu is a no-op on web.

export type { ElectronMenuItem } from "./native-menu"

/**
 * No-op on web. Browser handles context menus natively.
 * The platform-specific import plugin (specific-import.ts) will resolve
 * imports of `./native-menu` to this file in web builds.
 */
export const showElectronContextMenu = async (
  _items: import("./native-menu").ElectronMenuItem[],
): Promise<void> => {
  // noop — browser provides native context menu
}
```

This leverages the existing `createPlatformSpecificImportPlugin("web")` in `vite.config.ts` (line 296). Any import of `~/lib/native-menu` in a web build will automatically resolve to `lib/native-menu.web.ts`.

### 4.2 `lib/platform-service.ts` — Interface Documentation (RECOMMENDED)

Create this as a comment-heavy type file (see Section 2.2 above). It documents the contract for Areas 2 and 3 but has no runtime code — no new call sites, no runtime overhead.

Skipped: `lib/web-platform-service.ts` — the `ipcServices = null` + `?.` pattern is the web implementation. 25+ call sites won't be updated. Any meaningful web behaviors (Web Share API, clipboard) can be added directly at the one or two call sites that need them, not via a new service layer.

### 4.4 Build Config Note — No New Vite Config Needed

The existing `vite.config.ts` with `WEB_BUILD=1` already produces a complete web bundle in `apps/desktop/out/web/`. No new Vite config needed. See Section 9 for how to wire this into Docker deployment.

---

## 5. Auth Flow Migration

### 5.1 Current Electron Flow

```
User enters email+password in Form.tsx
    ↓ IN_ELECTRON = true branch (lines 180-193 in Form.tsx)
getElectronAuthService().signInWithCredential({ email, password, headers })
    ↓ IPC call → AuthService.signInWithCredential() in main process
AuthService builds Cookie header manually:
    buildBetterAuthSessionTokenCookieHeader(env.VITE_API_URL, token)
    ↓ POST to /better-auth/sign-in/email with Cookie header
Server returns { data: { sessionToken: "..." } }
    ↓ Back in renderer (Form.tsx lines 232-238)
setAuthSessionToken(token) → localStorage["auth_session_token"] = token
    ↓ handleSessionChanges()
ipcServices?.auth.sessionChanged(token)
    ↓ Main process: AuthService.sessionChanged()
        - updateNotificationsToken()
        - syncSessionToCliConfig(token)
```

On subsequent API calls:

```
lib/api-client.ts request interceptor (lines 32-38)
    → IN_ELECTRON check → getAuthSessionToken() from localStorage
    → Manually build Cookie header and inject it
```

**Why Electron needs manual Cookie injection**: Electron's renderer runs in a Chromium window but the `fetch()` calls from JS don't automatically send cookies stored by Electron's `session.cookies` API. The manual injection bridges this gap.

### 5.2 Target Web Flow

```
User enters email+password in Form.tsx
    ↓ IN_ELECTRON = false branch (lines 183-193)
loginHandler("credential", "browser", { email, password, headers })
    ↓ Calls better-auth client's signIn.email()
    ↓ POST to /better-auth/sign-in/email from browser
Server sets HTTP-only cookie: better-auth.session_token=xxx
    ↓ Browser stores cookie automatically (SameSite=Lax/None)
    ↓ handleSessionChanges()
window.location.reload()
```

On subsequent API calls:

```
lib/api-client.ts request interceptor:
    → IN_ELECTRON = false → authSessionToken = null
    → No Cookie injection → browser sends cookie automatically
    → fetch() uses credentials: "include" (set in FollowClient constructor, line 15)
```

**Key**: `credentials: "include"` at line 15 of `api-client.ts` ensures browser sends cookies cross-origin.

### 5.3 Migration Path

The migration is **already complete**. The two code paths exist in parallel:

- Electron: `getElectronAuthService()` IPC → manual Cookie header
- Web: `loginHandler("credential")` better-auth client → browser cookies

**What needs verification** (not code changes, but runtime testing):

1. CORS headers on API server allow `credentials: "include"` from the web app origin
2. `SameSite=None; Secure` cookie policy on the `better-auth.session_token` cookie
3. Session refresh works on web (the 12-hour interval in `queries/auth.ts` line 23 is correct)

### 5.4 Token-Based Auth (One-Time Token)

`modules/auth/TokenModal.tsx` already handles web: `oneTimeToken.apply({ token })` calls the better-auth endpoint directly without IPC. Web-compatible. ✓

---

## 6. Execution Order

Steps are numbered by dependency; steps on the same level can be parallelized.

### Step 1 — Prerequisite (Must happen first, blocks everything)

**Fix the one runtime crash:**

```
Create: lib/native-menu.web.ts
```

This is the single MUST-DO change. It prevents web bundles from crashing if `showElectronContextMenu` is ever called on web.

### Step 2 — Interface Artifact (Can be parallel with Step 1)

```
Create: lib/platform-service.ts     ← type documentation only
```

Additive, no runtime change. Areas 2 and 3 can reference these types for clarity.

### Step 3 — Verify Build Pipeline (After Steps 1-2)

```
cd apps/desktop
pnpm build:web  # = cross-env WEB_BUILD=1 vite build
```

Expected: Clean build with no Electron-import errors. The `native-menu.web.ts` stub ensures the `electron` type import in `native-menu.ts` is never included in the web bundle.

### Step 4 — Verify Auth Flow (After Step 3)

Test sequence:

1. Open web app in browser
2. Click login → `LoginModalContent` renders with `runtime="browser"`
3. Enter credentials → `loginHandler("credential", "browser")` → better-auth client
4. Server sets cookie → browser stores it
5. Navigate to main app → `lib/api-client.ts` sends cookie automatically
6. Verify 401 handling shows login modal (`setLoginModalShow(true)`)

### Step 5 — Integration Points for Areas 2 & 3

Publish the `IPlatformService` interface and `webPlatformService` so:

- Area 2 can use `webPlatformService.menu.showShareMenu()` instead of `ipcServices?.menu.showShareMenu()`
- Area 2 can use `webPlatformService.dock.setDockBadge()` in `setting-sync.tsx`
- Area 3 can use `webPlatformService.app.readClipboard()` in `modules/panel/cmdn.tsx`

### Step 6 — Notify Team

Signal Areas 2 and 3 that the foundation interfaces are published.

---

## 7. Risks & Mitigations

| Risk                                                               | Probability | Impact | Mitigation                                                                                                                    |
| ------------------------------------------------------------------ | ----------- | ------ | ----------------------------------------------------------------------------------------------------------------------------- |
| `lib/native-menu.ts` Electron code in web bundle                   | LOW         | LOW    | Create `lib/native-menu.web.ts` stub (Step 1) — bundle optimization, not crash fix                                            |
| `electron-ipc-decorator/client` not tree-shakeable in web bundle   | LOW         | MEDIUM | Verify bundle size; if large, alias `~/lib/client` to a null-returning stub for web: `lib/client.web.ts`                      |
| CORS policy blocks `credentials: "include"` on API server          | MEDIUM      | HIGH   | Verify API server `Access-Control-Allow-Origin` + `Access-Control-Allow-Credentials: true` (see `docker-compose.yml` line 63) |
| `better-auth.session_token` cookie `SameSite` policy causes issues | LOW         | HIGH   | Ensure server sets `SameSite=None; Secure` for cross-origin web app deployment                                                |
| `ipcServices?.method().then()` crash on web                        | NONE        | HIGH   | **Non-issue.** `?.` short-circuits the entire chain including `.then()`. Reviewer-1 confirmed correct (see §1a).              |
| `@follow/electron-main` module resolution fails in web build       | LOW         | MEDIUM | Vite alias in `vite.render.config.ts` line 46 — only used as `import type`, stripped at compile time                          |
| `ELECTRON` macro missing from web build                            | NONE        | HIGH   | `vite.config.ts` line 304 defines `ELECTRON: "false"` for web builds                                                          |
| `apm()` function in `initialize/index.ts` using undefined global   | LOW         | MEDIUM | `apm` is defined locally in `initialize/index.ts` lines 115–121 — not a global, no risk                                       |

### Mitigation for `electron-ipc-decorator/client` bundle concern:

If the bundle includes Electron-specific code, add to `vite.config.ts`:

```typescript
resolve: {
  alias: {
    ...viteRenderBaseConfig.resolve?.alias,
    "~/lib/client": resolve("layer/renderer/src/lib/client.web.ts"), // only for WEB_BUILD
  },
},
```

With `lib/client.web.ts`:

```typescript
// lib/client.web.ts — Web stub for IPC client
export const ipcServices = null
```

This is the safest option: explicit null, no Electron imports, minimal bundle size.

---

## 8. Integration Points with Area 2 & Area 3

### What Area 2 Depends On (from Area 1)

| Export                            | Source File                   | Used By (Area 2)                 |
| --------------------------------- | ----------------------------- | -------------------------------- |
| `ipcServices`                     | `lib/client.ts`               | All settings tabs, notifications |
| `IPlatformService` interface      | `lib/platform-service.ts`     | Settings UI (for type checking)  |
| `webPlatformService`              | `lib/web-platform-service.ts` | Share menu, context menus        |
| `authClient`, `signOut`, etc.     | `lib/auth.ts`                 | Auth settings, user profile      |
| `setAuthSessionToken`             | `lib/client-session.ts`       | (If any settings modify session) |
| `handleSessionChanges`, `signOut` | `queries/auth.ts`             | Auth modal, settings sign-out    |

### What Area 3 Depends On (from Area 1)

| Export                      | Source File                         | Used By (Area 3)                              |
| --------------------------- | ----------------------------------- | --------------------------------------------- |
| `ipcServices`               | `lib/client.ts`                     | Entry content (readability, code lang detect) |
| `webPlatformService`        | `lib/web-platform-service.ts`       | Clipboard read (`cmdn.tsx`), share            |
| `exportPageAsPdf`           | `lib/export.ts`                     | Entry actions (PDF export)                    |
| `showElectronContextMenu`   | `lib/native-menu.ts` (or `.web.ts`) | Context menus throughout                      |
| `followClient`, `followApi` | `lib/api-client.ts`                 | All data fetching                             |

### Interfaces That Area 2 & 3 MUST NOT Change

1. The `ipcServices` null-or-proxy contract — call sites must continue using `?.` optional chaining
2. `IPlatformService` type definitions — immutable once published in Step 2
3. `handleSessionChanges()` signature in `queries/auth.ts` — called from auth forms
4. `setAuthSessionToken()` signature in `lib/client-session.ts`
5. `exportPageAsPdf()` signature in `lib/export.ts`

### Notification Protocol

After Step 1 is complete (the `lib/native-menu.web.ts` fix), signal the team:

> "Area 1 Step 1 complete: `lib/native-menu.web.ts` created. The platform-specific import plugin will use this stub in web builds. Safe to proceed with context menu usage in Areas 2 & 3."

After Step 2 is complete:

> "Area 1 Step 2 complete: `lib/platform-service.ts` interface published. `lib/web-platform-service.ts` available for web-specific behaviors. All `ipcServices?.method()` calls remain unchanged — web behavior is null-safe. Areas 2 & 3 can now import `webPlatformService` for meaningful web behaviors."

---

## 9. Deployment Strategy

### 9.1 Current State

The `build:web` script (`cross-env WEB_BUILD=1 vite build`) outputs to `apps/desktop/out/web/`. Nothing in `docker-compose.yml` currently builds or serves this output:

- `web` service in `docker-compose.yml` (line 78) builds from `apps/ssr/Dockerfile`
- `apps/ssr/Dockerfile` (line 23) runs only `pnpm --filter @follow/ssr build` — no desktop web build
- The SSR serves its own SPA (login, register, share, OG image routes) via Fastify + sirv from `./dist`

**The gap**: The desktop web SPA exists as a build artifact but has no Docker service, no server, no routing.

### 9.2 Options Analysis

#### Option 1 (Recommended): Extend SSR Dockerfile to serve desktop web ✅

**Why**: The SSR already:

- Has a `*` catch-all handler in `src/router/global.ts` that serves an `index.html` template with SEO meta injection
- Uses `sirv("./dist")` to serve static assets
- Already has `COPY apps/desktop ./apps/desktop` in the Dockerfile builder stage (line 17)
- Is already the `web` service in `docker-compose.yml`

**What to add to `apps/ssr/Dockerfile` builder stage** (after line 22 `pnpm install`):

```dockerfile
# Build desktop web SPA (before SSR build, since SSR build:worker copies from desktop out)
RUN pnpm --filter Folo build:web
```

**What to change in `apps/ssr/Dockerfile` runner stage** (after line 37 `COPY dist/`):

```dockerfile
# Copy desktop web SPA assets alongside SSR assets
COPY --from=builder --chown=ssruser:nodejs /app/apps/desktop/out/web/ ./dist/
```

**What to change in `apps/ssr/src/router/global.ts`**:

Currently `prodHandler` imports `../../.generated/index.template` (the SSR's own pre-built template for login/register pages). The desktop web SPA has its own `index.html`.

The existing `*` catch-all in `global.ts` (line 39) already handles SPA routing — injects meta tags and returns HTML. We need to point it at the desktop web `index.html` for app routes.

Two sub-options:

1. **Sub-option A** (simpler): The desktop web's `index.html` (from `out/web/`) becomes the SSR's template. Since it's static HTML with meta injection, the SSR's `safeInjectMetaToTemplate` function works on any HTML document. Change the template import path to point to the desktop web build.
2. **Sub-option B** (cleaner separation): Keep SSR routes (`/login`, `/register`, `/share`) using the SSR template. Add a new `*` catch-all specifically for the app routes that reads `dist/index.html` from the desktop web build.

**Recommendation: Sub-option B** — it preserves the separation between SSR-rendered auth pages and the desktop web SPA.

Concretely, in `apps/ssr/src/router/global.ts`, `prodHandler`:

```typescript
const prodHandler = (app: FastifyInstance) => {
  // Existing SSR catch-all that does meta injection
  app.get("*", async (req, reply) => {
    // Read the desktop web index.html from dist/
    // (copied from apps/desktop/out/web/index.html)
    const fs = await import("node:fs/promises")
    const indexHtml = await fs.readFile("./dist/index.html", "utf-8")
    const { document } = parseHTML(indexHtml)
    await safeInjectMetaToTemplate(document, req, reply)
    // ... rest of existing logic
  })
}
```

**Pros**: SEO meta tags work, single Docker service, no new infrastructure.
**Cons**: Dockerfile becomes more complex; requires SSR code change in `global.ts` to use desktop web `index.html` instead of `.generated/index.template`.

#### Option 2: Separate nginx Docker service

Add a new service to `docker-compose.yml`:

```yaml
app:
  build:
    context: .
    dockerfile: apps/desktop/Dockerfile.web # new file
  container_name: folo-app
  ports:
    - "${APP_PORT:-3001}:80"
  networks:
    - folo-net
```

With `apps/desktop/Dockerfile.web`:

```dockerfile
FROM node:26-alpine AS builder
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/desktop ./apps/desktop
COPY packages ./packages
RUN npm install -g pnpm@10.17.0
RUN pnpm install --frozen-lockfile --prod=false
RUN pnpm run build:packages
RUN pnpm --filter Folo build:web

FROM nginx:alpine
COPY --from=builder /app/apps/desktop/out/web/ /usr/share/nginx/html/
COPY apps/desktop/nginx.web.conf /etc/nginx/conf.d/default.conf
```

With `apps/desktop/nginx.web.conf`:

```nginx
server {
    listen 80;
    root /usr/share/nginx/html;
    gzip on;
    gzip_types text/plain text/css application/javascript application/json;

    location / {
        try_files $uri $uri/ /index.html;
    }

    # Cache static assets aggressively (they have content hashes)
    location ~* \.(js|css|png|jpg|ico|woff2?)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }
}
```

**Pros**: Simplest, nginx is ideal for serving static SPAs, no SSR code changes, independent scaling.
**Cons**: No SEO meta injection (OG tags, entry/feed titles in `<meta>`), two separate web ports for users.

#### Option 3: Merge SSR and desktop web

Merge `apps/ssr` and `apps/desktop/layer/renderer` into a single unified app with both SSR meta injection and the SPA assets.

**Not recommended** — would be a significant architectural change, far outside this scope.

### 9.3 Recommendation

**Option 1 (Extend SSR)** is recommended because:

1. Zero new Docker services — uses the existing `web` container
2. The `apps/desktop` directory is already copied in the Dockerfile builder stage (line 17) — just add the build step
3. SSR meta injection provides OG tags for feed/entry sharing links — important for social previews
4. Single URL for the entire app (no port juggling)

**Files to modify** (outside Area 1's strict ownership — team lead must authorize):

- `apps/ssr/Dockerfile`: Add `RUN pnpm --filter Folo build:web` + copy step
- `apps/ssr/src/router/global.ts`: Use desktop web `index.html` instead of `.generated/index.template` for app routes
- `docker-compose.yml`: Add env var `APP_PORT` if needed (currently port 2234 is already the web port)

**Files within Area 1's ownership** (no changes needed):

- `apps/desktop/vite.config.ts`: Already outputs to `out/web/` — ✓
- `apps/desktop/package.json` `build:web` script: Already correct — ✓

### 9.4 CORS Configuration Required

Regardless of deployment option, the API server must allow credentials from the web app origin. From `docker-compose.yml` line 63:

```yaml
CORS_ORIGIN: "${CORS_ORIGIN:?CORS_ORIGIN must be set},http://localhost:${WEB_PORT:-2234}"
```

For production, `CORS_ORIGIN` env var must include the deployed web URL. The `followClient` in `lib/api-client.ts` sets `credentials: "include"` (line 15), which requires:

- `Access-Control-Allow-Origin: <exact-origin>` (not `*`)
- `Access-Control-Allow-Credentials: true`

---

## Appendix: Summary Table of File Changes

| File                                      | Status                       | Change Type                               |
| ----------------------------------------- | ---------------------------- | ----------------------------------------- |
| `lib/client.ts`                           | ✅ No change                 | Already web-safe                          |
| `lib/client-session.ts`                   | ✅ No change                 | Pure Web Storage API                      |
| `lib/api-client.ts`                       | ✅ No change                 | `IN_ELECTRON` guard present               |
| `lib/auth.ts`                             | ✅ No change                 | `IN_ELECTRON` guard present               |
| `lib/native-menu.ts`                      | ⚠️ No change (fixed by stub) | `.web.ts` created instead                 |
| `lib/export.ts`                           | ✅ No change                 | Web fallback already present              |
| `lib/load-language.ts`                    | ✅ No change                 | Web path already present                  |
| `lib/log.ts`                              | ✅ No change                 | `ELECTRON` macro guard                    |
| `main.tsx`                                | ✅ No change                 | `IN_ELECTRON` guards present              |
| `router.tsx`                              | ✅ No change                 | Plugin uses `.web.tsx` variant            |
| `router.web.tsx`                          | ✅ No change                 | Already BrowserRouter                     |
| `App.tsx`                                 | ✅ No change                 | `IN_ELECTRON` guards present              |
| `queries/auth.ts`                         | ✅ No change                 | Both branches present                     |
| `providers/root-providers.tsx`            | ✅ No change                 | `IN_ELECTRON` guards present              |
| `providers/invalidate-query-provider.tsx` | ✅ No change                 | Web variant exported                      |
| `providers/extension-expose-provider.tsx` | ✅ No change                 | `registerGlobalContext` is safe           |
| `providers/setting-sync.tsx`              | ✅ No change                 | `ipcServices?.dock.*` null-safe           |
| `hooks/common/useSyncTheme.ts`            | ✅ No change                 | Web variant exported                      |
| `hooks/common/useLoginModal.tsx`          | ✅ No change                 | `window.electron ?` check                 |
| `modules/auth/Form.tsx`                   | ✅ No change                 | Both `IN_ELECTRON` branches present       |
| `modules/auth/LoginModalContent.tsx`      | ✅ No change                 | Both branches present                     |
| `modules/auth/TokenModal.tsx`             | ✅ No change                 | Web-safe                                  |
| `initialize/index.ts`                     | ✅ No change                 | Electron events never called on web       |
| `constants/*`                             | ✅ No change                 | Web-safe constants                        |
| `global.d.ts`                             | ✅ No change                 | `ELECTRON` macro defined                  |
| `env.d.ts`                                | ✅ No change                 | Vite-defined constants                    |
| **`lib/native-menu.web.ts`**              | 🆕 **CREATE**                | Web stub — bundle optimization (LOW risk) |
| **`lib/platform-service.ts`**             | 🆕 **CREATE**                | Type documentation only, no runtime code  |
