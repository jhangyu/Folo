import type { ElectronAPI } from "@electron-toolkit/preload"

declare global {
  interface Window {
    electron?: ElectronAPI
    api?: { canWindowBlur: boolean }
  }

  interface ImportMetaEnv {
    readonly VITE_SELF_HOSTED?: string
    readonly VITE_AI_ENABLED?: string
  }

  export const ELECTRON: boolean
}

export {}
