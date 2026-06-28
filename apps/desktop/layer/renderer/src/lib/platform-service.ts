// lib/platform-service.ts
// Type-only documentation of the platform abstraction layer.
// Describes the contract for each service on Electron vs Web.
// No runtime implementation — the actual implementation uses ipcServices on Electron
// and null-safe optional chaining + native Web APIs on web.

/** App lifecycle and system operations */
export interface IAppService {
  getAppVersion: () => Promise<string>
  checkForUpdates: () => Promise<{ hasUpdate: boolean; error?: string }>
  switchAppLocale: (lang: string) => Promise<void> // Web: no-op (locale doesn't need native sync)
  rendererUpdateReload: () => Promise<void> // Web: no-op
  openExternal: (url: string) => Promise<void> // Web: window.open()
  windowAction: (input: WindowActionInput) => Promise<void> // Web: no-op (no native title bar)
  quitAndInstall: () => Promise<void> // Web: no-op
  readClipboard: () => Promise<string> // Web: navigator.clipboard.readText()
  search: (input: SearchInput) => Promise<unknown> // Web: no-op (browser has built-in search)
  clearSearch: () => Promise<void> // Web: no-op
  download: (url: string) => Promise<void> // Web: browser download via <a download>
  exportCurrentPageAsPdf: (input: { defaultPath?: string }) => Promise<string | null> // Web: window.print()
  getAppPath: () => Promise<string> // Web: no-op (returns empty)
  resolveAppAsarPath: (input: string) => Promise<string> // Web: returns path as-is
  readyToShowMainWindow: () => Promise<void> // Web: no-op
  openCacheFolder: () => Promise<void> // Web: no-op
  getCacheLimit: () => Promise<number> // Web: returns 0
  clearCache: () => Promise<void> // Web: browser cache API
  limitCacheSize: (input: number) => Promise<void> // Web: no-op
  revealLogFile: () => Promise<void> // Web: no-op
  getCacheSize: () => Promise<number> // Web: returns 0
  selectDirectory: () => Promise<string | null> // Web: no-op (returns null)
  checkPathExists: (input: string) => Promise<boolean> // Web: no-op (returns false)
}

/** Authentication with the backend */
export interface IAuthService {
  sessionChanged: (preferredToken?: string) => Promise<void> // Web: no-op (browser handles cookies)
  signOut: () => Promise<void> // Web: no-op (handled by signOutFn)
  signOutRemote: (token?: string) => Promise<void> // Web: no-op
  verifyTotp: (payload: TotpPayload) => Promise<AuthResult> // Web: use better-auth client directly
  signInWithCredential: (payload: CredentialPayload) => Promise<AuthResult> // Web: use better-auth client
  signUpWithCredential: (payload: SignUpPayload) => Promise<AuthResult> // Web: use better-auth client
  setSessionToken: (token: string) => Promise<void> // Web: no-op (browser cookies used)
}

/** CLI tool integration */
export interface ICliService {
  getInstallStatus: () => Promise<CliInstallStatus> // Web: not applicable
  installCli: (preferredToken?: string) => Promise<{ success: boolean; error?: string }>
  uninstallCli: () => Promise<{ success: boolean; error?: string }>
}

/** DevTools */
export interface IDebugService {
  inspectElement: (input: { x: number; y: number }) => Promise<void> // Web: no-op
}

/** macOS Dock badge */
export interface IDockService {
  pollingUpdateUnreadCount: () => Promise<void> // Web: no-op
  cancelPollingUpdateUnreadCount: () => Promise<void> // Web: no-op
  updateUnreadCount: () => Promise<void> // Web: no-op
  setDockBadge: (count: number) => Promise<void> // Web: update document.title with count
}

/** Native context menus and dialogs */
export interface IMenuService {
  showContextMenu: (input: { items: MenuItem[] }) => Promise<void>
  showConfirmDialog: (input: ConfirmDialogInput) => Promise<boolean> // Web: window.confirm()
  showShareMenu: (input: string) => Promise<void> // Web: Web Share API
}

/** Content reading/TTS/language detection */
export interface IReaderService {
  readability: (input: { url: string; html?: string }) => Promise<ReadabilityResult | null>
  tts: (input: TtsInput) => Promise<string | null>
  getVoices: () => Promise<TtsVoice[]>
  detectCodeStringLanguage: (input: { codeString: string }) => Promise<ModelResult | undefined>
}

/** System/UI settings */
export interface ISettingService {
  getLoginItemSettings: () => Promise<LoginItemSettings> // Web: no-op
  setLoginItemSettings: (input: LoginItemSettingsInput) => Promise<void> // Web: no-op
  openSettingWindow: () => Promise<void> // Web: navigate to /settings
  getSystemFonts: () => Promise<string[]> // Web: return [] (no system font access)
  getAppearance: () => Promise<"light" | "dark" | "system"> // Web: read from localStorage or prefers-color-scheme
  setAppearance: (appearance: "light" | "dark" | "system") => Promise<void> // Web: localStorage
  getMinimizeToTray: () => Promise<boolean> // Web: no-op
  setMinimizeToTray: (minimize: boolean) => Promise<void> // Web: no-op
  getProxyConfig: () => Promise<string | undefined> // Web: no-op
  setProxyConfig: (config: string) => Promise<void> // Web: no-op
  getMessagingToken: () => Promise<string | null> // Web: no-op
}

/** Third-party integrations */
export interface IIntegrationService {
  saveToObsidian: (input: ObsidianInput) => Promise<{ success: boolean; error?: string }>
  saveToEagle: (input: EagleInput) => Promise<unknown>
  setEagleContextMenuEnabled: (input: { enabled: boolean }) => Promise<void>
  loginToQBittorrent: (input: QBittorrentLoginInput) => Promise<string | undefined>
  addMagnet: (input: AddMagnetInput) => Promise<string | undefined>
  customFetch: (input: CustomFetchInput) => Promise<CustomFetchResult> // Web: use fetch() directly
  openURLScheme: (scheme: string) => Promise<{ success: boolean }> // Web: window.open()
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

// Placeholder types for parameters and return values
// These are defined elsewhere in the codebase and referenced here for completeness

export type WindowActionInput = Record<string, unknown>

export type SearchInput = Record<string, unknown>

export type TotpPayload = Record<string, unknown>

export type AuthResult = Record<string, unknown>

export type CredentialPayload = Record<string, unknown>

export type SignUpPayload = Record<string, unknown>

export type CliInstallStatus = Record<string, unknown>

export type MenuItem = Record<string, unknown>

export type ConfirmDialogInput = Record<string, unknown>

export type ReadabilityResult = Record<string, unknown>

export type TtsInput = Record<string, unknown>

export type TtsVoice = Record<string, unknown>

export type ModelResult = Record<string, unknown>

export type LoginItemSettings = Record<string, unknown>

export type LoginItemSettingsInput = Record<string, unknown>

export type ObsidianInput = Record<string, unknown>

export type EagleInput = Record<string, unknown>

export type QBittorrentLoginInput = Record<string, unknown>

export type AddMagnetInput = Record<string, unknown>

export type CustomFetchInput = Record<string, unknown>

export type CustomFetchResult = Record<string, unknown>
