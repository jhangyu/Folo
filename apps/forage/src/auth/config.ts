/**
 * Auth configuration constants
 * Social provider credentials and other auth-specific settings are read from process.env here,
 * as they are optional and not required for startup (unlike core env vars in env.ts).
 */
import { env } from "../env"

export const authConfig = {
  /** Session cookie name used by better-auth */
  cookieName: "better-auth.session_token",

  /** Trusted origins for CORS / CSRF during auth flows */
  trustedOrigins: process.env["AUTH_TRUSTED_ORIGINS"]
    ? process.env["AUTH_TRUSTED_ORIGINS"].split(",").map((o) => o.trim())
    : ["http://localhost:3000", "http://localhost:2234", "https://app.folo.is"],

  /** Google OAuth */
  google: {
    clientId: process.env["GOOGLE_CLIENT_ID"] ?? "",
    clientSecret: process.env["GOOGLE_CLIENT_SECRET"] ?? "",
  },

  /** GitHub OAuth */
  github: {
    clientId: process.env["GITHUB_CLIENT_ID"] ?? "",
    clientSecret: process.env["GITHUB_CLIENT_SECRET"] ?? "",
  },

  /** Apple OAuth (mobile) */
  apple: {
    clientId: process.env["APPLE_CLIENT_ID"] ?? "",
    clientSecret: process.env["APPLE_CLIENT_SECRET"] ?? "",
  },

  /** SMTP / Resend settings for transactional email */
  email: {
    from: process.env["EMAIL_FROM"] ?? "noreply@folo.is",
    resendApiKey: process.env["RESEND_API_KEY"] ?? "",
  },

  /** reCAPTCHA v3 secret for server-side token verification */
  recaptchaSecret: process.env["RECAPTCHA_SECRET_KEY"] ?? "",

  /** Referral code header / cookie name */
  referralCodeHeader: "folo-referral-code",

  /**
   * Whether email verification is required before sign-in.
   * Set REQUIRE_EMAIL_VERIFICATION=true in production with SMTP configured.
   * Defaults to false for local development.
   */
  requireEmailVerification: env.REQUIRE_EMAIL_VERIFICATION,
} as const
