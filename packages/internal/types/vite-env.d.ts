/// <reference types="vite/client" />

interface ImportMetaEnv {
  VITE_WEB_URL: string
  VITE_API_URL: string
  VITE_SENTRY_DSN: string
  VITE_FIREBASE_CONFIG: string
  readonly VITE_SELF_HOSTED?: string
  readonly VITE_AI_ENABLED?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
