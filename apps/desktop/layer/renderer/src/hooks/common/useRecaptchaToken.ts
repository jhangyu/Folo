type FoloE2EWindow = Window &
  typeof globalThis & {
    __FOLO_E2E_RECAPTCHA_TOKEN__?: string
  }

const requestRecaptchaToken = async (_action: string) => {
  const e2eToken = (window as FoloE2EWindow).__FOLO_E2E_RECAPTCHA_TOKEN__
  if (e2eToken) {
    return e2eToken
  }

  if (
    navigator.webdriver ||
    window.location.hostname === "localhost" ||
    window.location.hostname === "127.0.0.1"
  ) {
    return "e2e-token"
  }

  return null
}

// ponytail: self-hosted fork has no reCAPTCHA provider mounted (see root-providers.tsx), so this
// never executes a real reCAPTCHA challenge. e2e/localhost paths are preserved for test fixtures
// that still set `__FOLO_E2E_RECAPTCHA_TOKEN__`; everything else resolves to `null`, which callers
// already treat as "omit the x-token header" (see modules/auth/Form.tsx).
export const useRecaptchaToken = () => requestRecaptchaToken
