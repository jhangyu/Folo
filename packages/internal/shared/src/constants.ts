import type { ElectronAPI } from "@electron-toolkit/preload"

declare const globalThis: {
  window: Window & {
    electron?: ElectronAPI
    api?: { canWindowBlur: boolean }
  }
  electron?: ElectronAPI
}

export enum ModeEnum {
  development = "development",
  staging = "staging",
  production = "production",
}

export const MODE = import.meta.env?.MODE as ModeEnum

export const { PROD } = import.meta.env ?? {}

export const DEV =
  "process" in globalThis ? process.env.NODE_ENV === "development" : import.meta.env.DEV

export const LEGACY_APP_PROTOCOL = DEV ? "follow-dev" : "follow"
export const APP_PROTOCOL = DEV ? "folo-dev" : "folo"
export const DEEPLINK_SCHEME = `${APP_PROTOCOL}://` as const

export const SYSTEM_CAN_UNDER_BLUR_WINDOW = globalThis?.window?.electron
  ? globalThis?.window.api?.canWindowBlur
  : false

declare const ELECTRON: boolean
/**
 * Current build type for electron
 */
export const ELECTRON_BUILD = !!ELECTRON
export const WEB_BUILD = !ELECTRON

export const IN_ELECTRON = !!globalThis["electron"] || ELECTRON_BUILD

export const MICROSOFT_STORE_BUILD =
  typeof process !== "undefined"
    ? process.platform === "win32" &&
      (process.windowsStore || process.execPath.startsWith("C:\\Program Files\\WindowsApps"))
    : false

/**
 * Self-hosted mode — disables analytics (PostHog), error reporting (Sentry),
 * and routes image proxy through local API instead of upstream CDN.
 * Defaults to `false` when `VITE_SELF_HOSTED` env var is not set.
 *
 * In Docker/SSR, `import.meta.env.VITE_SELF_HOSTED` is undefined at Vite build
 * time because VITE_SELF_HOSTED is a runtime-only env var.  The SSR server
 * injects it via a `<script>` that sets `globalThis.__followEnv` *before* any
 * app JS modules load, so reading it here at module-evaluation time is safe.
 */
export const SELF_HOSTED =
  (globalThis as any).__followEnv?.VITE_SELF_HOSTED === "true" ||
  import.meta.env.VITE_SELF_HOSTED === "true"

/**
 * AI feature flag — controls whether AI features (e.g. 3D spline models) are loaded.
 * Defaults to `true` when `VITE_AI_ENABLED` env var is not set.
 * Set to "false" to disable.
 */
export const AI_ENABLED = import.meta.env.VITE_AI_ENABLED !== "false"
