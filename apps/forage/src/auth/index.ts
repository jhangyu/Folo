import { betterAuth } from "better-auth"
import { drizzleAdapter } from "better-auth/adapters/drizzle"
import { magicLink, oneTimeToken, twoFactor } from "better-auth/plugins"

import { db } from "../db"
import {
  accountsTable,
  sessionsTable,
  twoFactorTable,
  usersTable,
  verificationsTable,
} from "../db/schema/users"
import { env } from "../env"
import { generateSnowflakeId } from "../lib/id"
import { authConfig } from "./config"
import { customGetProviders } from "./plugins/custom-get-providers"

/**
 * Better-auth server instance.
 *
 * Handles all `/better-auth/*` routes including:
 *   - Email / password sign-in and sign-up
 *   - Social providers: Google, GitHub, Apple
 *   - Passwordless magic-link flow
 *   - Two-factor authentication (TOTP)
 *   - Session management via secure cookies
 */
export const auth = betterAuth({
  /**
   * Base path must match the Hono mount point in src/index.ts.
   * Mounted at "/better-auth" to match the client SDK expectations.
   */
  basePath: "/better-auth",
  baseURL: env.BETTER_AUTH_URL,

  secret: env.AUTH_SECRET,

  /**
   * Drizzle ORM adapter backed by the shared PostgreSQL connection.
   * Task #2 (impl-database) owns the `db` export and schema.
   */
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      users: usersTable,
      sessions: sessionsTable,
      accounts: accountsTable,
      verifications: verificationsTable,
      twoFactor: twoFactorTable,
    },
    usePlural: true,
  }),

  /**
   * Cookie-based sessions (default for better-auth).
   * The client SDK reads `better-auth.session_token`.
   */
  session: {
    cookieName: authConfig.cookieName,
    expiresIn: 60 * 60 * 24 * 30, // 30 days
    updateAge: 60 * 60 * 24, // refresh if older than 1 day
  },

  /** Trusted origins for CSRF protection */
  trustedOrigins: authConfig.trustedOrigins,

  /**
   * Email / password authentication.
   * Supports: sign-in, sign-up, change-password, forget-password, reset-password.
   */
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: authConfig.requireEmailVerification ?? false,
    sendResetPassword: async (data, _request) => {
      // TODO: integrate Resend / SMTP to send password-reset email
      // data.user.email, data.url, data.token are available
      console.info("[auth] sendResetPassword to", data.user.email)
    },
  },

  /**
   * Social providers.
   * Credentials are read from environment; provider is disabled when credentials are absent.
   */
  socialProviders: {
    ...(authConfig.google.clientId && {
      google: {
        clientId: authConfig.google.clientId,
        clientSecret: authConfig.google.clientSecret,
      },
    }),
    ...(authConfig.github.clientId && {
      github: {
        clientId: authConfig.github.clientId,
        clientSecret: authConfig.github.clientSecret,
      },
    }),
    ...(authConfig.apple.clientId && {
      apple: {
        clientId: authConfig.apple.clientId,
        clientSecret: authConfig.apple.clientSecret,
      },
    }),
  },

  plugins: [
    /**
     * Passwordless magic-link login.
     * Client calls: `POST /better-auth/sign-in/magic-link`
     */
    magicLink({
      sendMagicLink: async (data) => {
        // TODO: integrate Resend / SMTP to send magic-link email
        // NOTE: do NOT log data.url — it contains a one-time secret token
        console.info("[auth] sendMagicLink to", data.email)
      },
    }),

    /**
     * Two-factor authentication (TOTP via authenticator apps).
     * Client calls: enable / disable / verify-totp endpoints.
     */
    twoFactor({
      issuer: "Folo",
    }),

    /**
     * Custom plugin: exposes GET /better-auth/get-providers.
     * Returns the map of enabled auth providers based on env configuration.
     */
    customGetProviders,

    /**
     * One-time token plugin.
     * Registers:
     *   - POST /better-auth/one-time-token/generate
     *   - POST /better-auth/one-time-token/apply
     */
    oneTimeToken(),
  ],

  /**
   * User model extension — extra fields surfaced in the session response.
   * These mirror the `AuthUser` fields referenced in the API spec (section 1.2).
   */
  user: {
    additionalFields: {
      handle: {
        type: "string",
        required: false,
        defaultValue: null,
      },
      bio: {
        type: "string",
        required: false,
        defaultValue: null,
      },
      website: {
        type: "string",
        required: false,
        defaultValue: null,
      },
      socialLinks: {
        type: "string", // stored as JSON string
        required: false,
        defaultValue: null,
      },
      role: {
        type: "string",
        required: false,
        defaultValue: "user",
      },
      suspended: {
        type: "boolean",
        required: false,
        defaultValue: false,
      },
      deleted: {
        type: "boolean",
        required: false,
        defaultValue: false,
      },
      isAnonymous: {
        type: "boolean",
        required: false,
        defaultValue: false,
      },
    },
  },

  /**
   * Use snowflake IDs instead of better-auth's default 32-char alphanumeric IDs.
   * This ensures user/session/account IDs pass isBizId validation and stay
   * consistent with the ID format used across all other entities (feeds,
   * entries, subscriptions, etc.).
   */
  advanced: {
    database: {
      generateId: () => generateSnowflakeId(),
    },
  },
})

export type Auth = typeof auth
