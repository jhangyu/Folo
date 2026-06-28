/**
 * API spec definitions for all /better-auth/* endpoints.
 *
 * This file is the SINGLE SOURCE OF TRUTH for the `ApiEndpointSpec` interface.
 * All other spec files import `ApiEndpointSpec` from here.
 *
 * Reference: docs/logs/2026-06-24/backend-api-requirements.md Section 1
 * Route handler: apps/forage/src/routes/auth.ts
 * Auth config:   apps/forage/src/auth/index.ts
 *
 * Auth mechanism: Cookie (`better-auth.session_token`) + optional headers
 * Required headers on auth actions:
 *   X-Client-Id        — unique client identifier
 *   X-Session-Id       — session identifier
 *   x-token: r3:{...}  — reCAPTCHA token
 *   folo-referral-code — referral code
 */

// ---------------------------------------------------------------------------
// Shared interface — imported by all other spec files
// ---------------------------------------------------------------------------

/** A single test case within an endpoint spec */
export interface EndpointTestCase {
  /** Human-readable test case name */
  name: string
  /** Whether this test case requires an authenticated session */
  auth?: boolean
  /** Inputs sent to the endpoint */
  request: {
    /** URL path parameters, e.g. { id: "user_123" } */
    params?: Record<string, string>
    /** Query-string parameters */
    query?: Record<string, any>
    /** JSON request body */
    body?: Record<string, any>
    /** HTTP request headers (merged with defaults) */
    headers?: Record<string, string>
  }
  /** Expected HTTP status code */
  expectedStatus: number
  /**
   * Expected response body shape (partial match).
   * Use `expectedResponse` as an alias — both are accepted.
   */
  expectedBody?: Record<string, any>
  /** Alias for `expectedBody` (used by some spec files) */
  expectedResponse?: Record<string, any>
}

/** Top-level spec for a single REST endpoint */
export interface ApiEndpointSpec {
  /** HTTP method */
  method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE"
  /** Path relative to the API base URL, e.g. "/better-auth/sign-in/email" */
  path: string
  /** Short human-readable description of what the endpoint does */
  description: string
  /**
   * Whether the endpoint requires authentication by default.
   * Individual test cases may override this with their own `auth` field.
   */
  auth?: boolean
  /** Ordered list of test cases covering happy paths, auth failures, and validation errors */
  cases: EndpointTestCase[]
}

// ---------------------------------------------------------------------------
// Auth endpoint specs
// ---------------------------------------------------------------------------

export const authSpecs: ApiEndpointSpec[] = [
  // -------------------------------------------------------------------------
  // POST /better-auth/sign-in/email — email / password login
  // -------------------------------------------------------------------------
  {
    method: "POST",
    path: "/better-auth/sign-in/email",
    description: "Sign in with email and password; returns session token and sets session cookie",
    auth: false,
    cases: [
      {
        name: "happy path — returns token and session on valid credentials",
        auth: false,
        request: {
          body: { email: "user@example.com", password: "SecurePass123!" },
          headers: {
            "X-Client-Id": "client_abc",
            "X-Session-Id": "sess_xyz",
            "x-token": "r3:recaptchaTokenValue",
          },
        },
        expectedStatus: 200,
        expectedBody: {
          token: "<session-token>",
          session: {
            id: "<session-id>",
            userId: "<user-id>",
            expiresAt: "2026-07-24T00:00:00.000Z",
          },
        },
      },
      {
        name: "happy path — returns twoFactorRedirect when 2FA is enabled",
        auth: false,
        request: {
          body: { email: "2fa_user@example.com", password: "SecurePass123!" },
        },
        expectedStatus: 200,
        expectedBody: { twoFactorRedirect: true },
      },
      {
        name: "validation error — missing email returns 400",
        auth: false,
        request: {
          body: { password: "SecurePass123!" },
        },
        expectedStatus: 400,
      },
      {
        name: "validation error — missing password returns 400",
        auth: false,
        request: {
          body: { email: "user@example.com" },
        },
        expectedStatus: 400,
      },
      {
        name: "auth failure — wrong credentials returns 401",
        auth: false,
        request: {
          body: { email: "user@example.com", password: "WrongPassword!" },
        },
        expectedStatus: 401,
      },
    ],
  },

  // -------------------------------------------------------------------------
  // POST /better-auth/sign-in/social — OAuth social login
  // -------------------------------------------------------------------------
  {
    method: "POST",
    path: "/better-auth/sign-in/social",
    description:
      "Initiate OAuth login with a social provider (Google / GitHub / Apple); redirects to provider",
    auth: false,
    cases: [
      {
        name: "happy path — Google provider redirects to OAuth consent page",
        auth: false,
        request: {
          body: {
            provider: "google",
            callbackURL: "https://app.folo.is/auth/callback",
          },
        },
        expectedStatus: 302,
      },
      {
        name: "happy path — GitHub provider redirects to OAuth consent page",
        auth: false,
        request: {
          body: {
            provider: "github",
            callbackURL: "https://app.folo.is/auth/callback",
          },
        },
        expectedStatus: 302,
      },
      {
        name: "validation error — unsupported provider returns 400",
        auth: false,
        request: {
          body: {
            provider: "twitter",
            callbackURL: "https://app.folo.is/auth/callback",
          },
        },
        expectedStatus: 400,
      },
      {
        name: "validation error — missing provider returns 400",
        auth: false,
        request: {
          body: { callbackURL: "https://app.folo.is/auth/callback" },
        },
        expectedStatus: 400,
      },
    ],
  },

  // -------------------------------------------------------------------------
  // POST /better-auth/sign-in/magic-link — passwordless magic link
  // -------------------------------------------------------------------------
  {
    method: "POST",
    path: "/better-auth/sign-in/magic-link",
    description: "Send a passwordless magic-link email; user clicks the link to authenticate",
    auth: false,
    cases: [
      {
        name: "happy path — sends magic link to valid email address",
        auth: false,
        request: {
          body: {
            email: "user@example.com",
            name: "Test User",
            callbackURL: "https://app.folo.is/",
          },
        },
        expectedStatus: 200,
      },
      {
        name: "validation error — missing email returns 400",
        auth: false,
        request: {
          body: { name: "Test User", callbackURL: "https://app.folo.is/" },
        },
        expectedStatus: 400,
      },
      {
        name: "validation error — invalid email format returns 400",
        auth: false,
        request: {
          body: { email: "not-an-email", name: "Test User", callbackURL: "https://app.folo.is/" },
        },
        expectedStatus: 400,
      },
    ],
  },

  // -------------------------------------------------------------------------
  // POST /better-auth/sign-up/email — email registration
  // -------------------------------------------------------------------------
  {
    method: "POST",
    path: "/better-auth/sign-up/email",
    description:
      "Register a new account with email and password; returns session token and sets cookie",
    auth: false,
    cases: [
      {
        name: "happy path — creates new account and returns token + session",
        auth: false,
        request: {
          body: {
            email: "newuser@example.com",
            password: "SecurePass123!",
            name: "New User",
            callbackURL: "https://app.folo.is/",
          },
          headers: {
            "X-Client-Id": "client_abc",
            "X-Session-Id": "sess_xyz",
            "x-token": "r3:recaptchaTokenValue",
            "folo-referral-code": "REF123",
          },
        },
        expectedStatus: 200,
        expectedBody: {
          token: "<session-token>",
          session: {
            id: "<session-id>",
            userId: "<user-id>",
          },
        },
      },
      {
        name: "validation error — missing email returns 400",
        auth: false,
        request: {
          body: { password: "SecurePass123!", name: "New User" },
        },
        expectedStatus: 400,
      },
      {
        name: "validation error — missing password returns 400",
        auth: false,
        request: {
          body: { email: "newuser@example.com", name: "New User" },
        },
        expectedStatus: 400,
      },
      {
        name: "conflict error — email already registered returns 422",
        auth: false,
        request: {
          body: {
            email: "existing@example.com",
            password: "SecurePass123!",
            name: "Existing User",
          },
        },
        expectedStatus: 422,
      },
    ],
  },

  // -------------------------------------------------------------------------
  // POST /better-auth/sign-out — sign out / invalidate session
  // -------------------------------------------------------------------------
  {
    method: "POST",
    path: "/better-auth/sign-out",
    description: "Invalidate the current session and clear the session cookie",
    auth: true,
    cases: [
      {
        name: "happy path — signed-in user successfully signs out",
        auth: true,
        request: {},
        expectedStatus: 200,
        expectedBody: { success: true },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {},
        expectedStatus: 401,
      },
    ],
  },

  // -------------------------------------------------------------------------
  // POST /better-auth/one-time-token/apply — apply one-time auth token
  // -------------------------------------------------------------------------
  {
    method: "POST",
    path: "/better-auth/one-time-token/apply",
    description: "Consume a one-time auth token to establish a new session",
    auth: false,
    cases: [
      {
        name: "happy path — valid one-time token establishes a new session",
        auth: false,
        request: {
          body: { token: "valid_one_time_token_abc123" },
        },
        expectedStatus: 200,
      },
      {
        name: "validation error — expired or invalid token returns 400",
        auth: false,
        request: {
          body: { token: "invalid_or_expired_token" },
        },
        expectedStatus: 400,
      },
      {
        name: "validation error — missing token returns 400",
        auth: false,
        request: {
          body: {},
        },
        expectedStatus: 400,
      },
    ],
  },

  // -------------------------------------------------------------------------
  // GET /better-auth/get-session — get current session + user data
  // -------------------------------------------------------------------------
  {
    method: "GET",
    path: "/better-auth/get-session",
    description: "Retrieve the current session and full AuthUser profile",
    auth: true,
    cases: [
      {
        name: "happy path — authenticated request returns session and user",
        auth: true,
        request: {},
        expectedStatus: 200,
        expectedBody: {
          user: {
            id: "<user-id>",
            name: "Test User",
            email: "user@example.com",
            emailVerified: true,
            image: null,
            handle: null,
            bio: null,
            website: null,
            socialLinks: null,
            role: "user",
            suspended: false,
            deleted: false,
            isAnonymous: false,
            twoFactorEnabled: false,
            createdAt: "2026-06-24T00:00:00.000Z",
            updatedAt: "2026-06-24T00:00:00.000Z",
          },
          session: {
            id: "<session-id>",
            userId: "<user-id>",
            expiresAt: "2026-07-24T00:00:00.000Z",
          },
          rsshubSubscriptionLimit: 1,
          feedSubscriptionLimit: 200,
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {},
        expectedStatus: 401,
      },
    ],
  },

  // -------------------------------------------------------------------------
  // POST /better-auth/update-user — update user profile
  // -------------------------------------------------------------------------
  {
    method: "POST",
    path: "/better-auth/update-user",
    description:
      "Update the authenticated user's profile fields (name, handle, image, bio, website, socialLinks)",
    auth: true,
    cases: [
      {
        name: "happy path — updates name and bio, returns updated user",
        auth: true,
        request: {
          body: {
            name: "Updated Name",
            bio: "Short bio text",
          },
        },
        expectedStatus: 200,
        expectedBody: {
          user: {
            name: "Updated Name",
            bio: "Short bio text",
          },
        },
      },
      {
        name: "happy path — updates social links as JSON string",
        auth: true,
        request: {
          body: {
            socialLinks: JSON.stringify({ twitter: "https://twitter.com/user" }),
          },
        },
        expectedStatus: 200,
        expectedBody: {
          user: {
            socialLinks: JSON.stringify({ twitter: "https://twitter.com/user" }),
          },
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          body: { name: "Updated Name" },
        },
        expectedStatus: 401,
      },
      {
        name: "validation error — handle containing spaces returns 400",
        auth: true,
        request: {
          body: { handle: "invalid handle" },
        },
        expectedStatus: 400,
      },
    ],
  },

  // -------------------------------------------------------------------------
  // POST /better-auth/change-email — change email address
  // -------------------------------------------------------------------------
  {
    method: "POST",
    path: "/better-auth/change-email",
    description:
      "Initiate an email-change flow; sends a verification link to the new email address",
    auth: true,
    cases: [
      {
        name: "happy path — sends verification email to new address",
        auth: true,
        request: {
          body: { newEmail: "newemail@example.com" },
        },
        expectedStatus: 200,
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          body: { newEmail: "newemail@example.com" },
        },
        expectedStatus: 401,
      },
      {
        name: "validation error — missing newEmail returns 400",
        auth: true,
        request: {
          body: {},
        },
        expectedStatus: 400,
      },
      {
        name: "validation error — invalid email format returns 400",
        auth: true,
        request: {
          body: { newEmail: "not-an-email" },
        },
        expectedStatus: 400,
      },
    ],
  },

  // -------------------------------------------------------------------------
  // POST /better-auth/change-password — change password
  // -------------------------------------------------------------------------
  {
    method: "POST",
    path: "/better-auth/change-password",
    description:
      "Change the authenticated user's password; optionally revoke other active sessions",
    auth: true,
    cases: [
      {
        name: "happy path — changes password and keeps other sessions",
        auth: true,
        request: {
          body: {
            currentPassword: "OldPass123!",
            newPassword: "NewPass456!",
            revokeOtherSessions: false,
          },
        },
        expectedStatus: 200,
      },
      {
        name: "happy path — changes password and revokes other sessions",
        auth: true,
        request: {
          body: {
            currentPassword: "OldPass123!",
            newPassword: "NewPass456!",
            revokeOtherSessions: true,
          },
        },
        expectedStatus: 200,
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          body: {
            currentPassword: "OldPass123!",
            newPassword: "NewPass456!",
            revokeOtherSessions: false,
          },
        },
        expectedStatus: 401,
      },
      {
        name: "validation error — wrong current password returns 400",
        auth: true,
        request: {
          body: {
            currentPassword: "WrongOldPass!",
            newPassword: "NewPass456!",
            revokeOtherSessions: false,
          },
        },
        expectedStatus: 400,
      },
      {
        name: "validation error — missing currentPassword returns 400",
        auth: true,
        request: {
          body: {
            newPassword: "NewPass456!",
            revokeOtherSessions: false,
          },
        },
        expectedStatus: 400,
      },
    ],
  },

  // -------------------------------------------------------------------------
  // POST /better-auth/forget-password — request password reset email
  // -------------------------------------------------------------------------
  {
    method: "POST",
    path: "/better-auth/forget-password",
    description: "Send a password-reset email to the provided address",
    auth: false,
    cases: [
      {
        name: "happy path — sends reset email for registered address",
        auth: false,
        request: {
          body: {
            email: "user@example.com",
            redirectTo: "https://app.folo.is/reset-password",
          },
        },
        expectedStatus: 200,
      },
      {
        name: "happy path — returns 200 even for unregistered email (prevents enumeration)",
        auth: false,
        request: {
          body: {
            email: "unknown@example.com",
            redirectTo: "https://app.folo.is/reset-password",
          },
        },
        expectedStatus: 200,
      },
      {
        name: "validation error — missing email returns 400",
        auth: false,
        request: {
          body: { redirectTo: "https://app.folo.is/reset-password" },
        },
        expectedStatus: 400,
      },
      {
        name: "validation error — invalid email format returns 400",
        auth: false,
        request: {
          body: { email: "not-an-email", redirectTo: "https://app.folo.is/reset-password" },
        },
        expectedStatus: 400,
      },
    ],
  },

  // -------------------------------------------------------------------------
  // POST /better-auth/reset-password — reset password with token
  // -------------------------------------------------------------------------
  {
    method: "POST",
    path: "/better-auth/reset-password",
    description: "Set a new password using a one-time reset token received by email",
    auth: false,
    cases: [
      {
        name: "happy path — valid token and new password resets successfully",
        auth: false,
        request: {
          body: {
            newPassword: "NewSecurePass789!",
            token: "valid_reset_token_abc123",
          },
        },
        expectedStatus: 200,
      },
      {
        name: "validation error — expired or invalid token returns 400",
        auth: false,
        request: {
          body: {
            newPassword: "NewSecurePass789!",
            token: "expired_or_invalid_token",
          },
        },
        expectedStatus: 400,
      },
      {
        name: "validation error — missing token returns 400",
        auth: false,
        request: {
          body: { newPassword: "NewSecurePass789!" },
        },
        expectedStatus: 400,
      },
      {
        name: "validation error — missing newPassword returns 400",
        auth: false,
        request: {
          body: { token: "valid_reset_token_abc123" },
        },
        expectedStatus: 400,
      },
    ],
  },

  // -------------------------------------------------------------------------
  // POST /better-auth/send-verification-email — send email verification
  // -------------------------------------------------------------------------
  {
    method: "POST",
    path: "/better-auth/send-verification-email",
    description: "Send an email verification link to the provided address",
    auth: false,
    cases: [
      {
        name: "happy path — sends verification email to valid address",
        auth: false,
        request: {
          body: { email: "user@example.com" },
        },
        expectedStatus: 200,
      },
      {
        name: "validation error — missing email returns 400",
        auth: false,
        request: {
          body: {},
        },
        expectedStatus: 400,
      },
      {
        name: "validation error — invalid email format returns 400",
        auth: false,
        request: {
          body: { email: "not-an-email" },
        },
        expectedStatus: 400,
      },
    ],
  },

  // -------------------------------------------------------------------------
  // POST /better-auth/two-factor/enable — enable 2FA
  // -------------------------------------------------------------------------
  {
    method: "POST",
    path: "/better-auth/two-factor/enable",
    description:
      "Enable TOTP two-factor authentication; returns a QR-code URI for authenticator apps",
    auth: true,
    cases: [
      {
        name: "happy path — returns totpURI on valid password confirmation",
        auth: true,
        request: {
          body: { password: "SecurePass123!" },
        },
        expectedStatus: 200,
        expectedBody: {
          totpURI: "otpauth://totp/Folo:user%40example.com?secret=BASE32SECRET&issuer=Folo",
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          body: { password: "SecurePass123!" },
        },
        expectedStatus: 401,
      },
      {
        name: "validation error — wrong password returns 400",
        auth: true,
        request: {
          body: { password: "WrongPassword!" },
        },
        expectedStatus: 400,
      },
      {
        name: "validation error — missing password returns 400",
        auth: true,
        request: {
          body: {},
        },
        expectedStatus: 400,
      },
    ],
  },

  // -------------------------------------------------------------------------
  // POST /better-auth/two-factor/disable — disable 2FA
  // -------------------------------------------------------------------------
  {
    method: "POST",
    path: "/better-auth/two-factor/disable",
    description: "Disable TOTP two-factor authentication after confirming current password",
    auth: true,
    cases: [
      {
        name: "happy path — disables 2FA on valid password confirmation",
        auth: true,
        request: {
          body: { password: "SecurePass123!" },
        },
        expectedStatus: 200,
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          body: { password: "SecurePass123!" },
        },
        expectedStatus: 401,
      },
      {
        name: "validation error — wrong password returns 400",
        auth: true,
        request: {
          body: { password: "WrongPassword!" },
        },
        expectedStatus: 400,
      },
      {
        name: "validation error — missing password returns 400",
        auth: true,
        request: {
          body: {},
        },
        expectedStatus: 400,
      },
    ],
  },

  // -------------------------------------------------------------------------
  // POST /better-auth/two-factor/verify-totp — verify TOTP code
  // -------------------------------------------------------------------------
  {
    method: "POST",
    path: "/better-auth/two-factor/verify-totp",
    description: "Complete the 2FA login step by verifying a TOTP code from an authenticator app",
    auth: false,
    cases: [
      {
        name: "happy path — valid TOTP code creates session and sets cookie",
        auth: false,
        request: {
          body: { code: "123456", trustDevice: false },
        },
        expectedStatus: 200,
        expectedBody: {
          session: { token: "<session-token>" },
        },
      },
      {
        name: "happy path — trustDevice=true marks device as trusted",
        auth: false,
        request: {
          body: { code: "123456", trustDevice: true },
        },
        expectedStatus: 200,
        expectedBody: {
          session: { token: "<session-token>" },
        },
      },
      {
        name: "validation error — invalid TOTP code returns 400",
        auth: false,
        request: {
          body: { code: "000000" },
        },
        expectedStatus: 400,
      },
      {
        name: "validation error — missing code returns 400",
        auth: false,
        request: {
          body: {},
        },
        expectedStatus: 400,
      },
    ],
  },

  // -------------------------------------------------------------------------
  // GET /better-auth/list-accounts — list linked accounts
  // -------------------------------------------------------------------------
  {
    method: "GET",
    path: "/better-auth/list-accounts",
    description: "List all OAuth/social accounts linked to the authenticated user",
    auth: true,
    cases: [
      {
        name: "happy path — returns array of linked accounts with provider info",
        auth: true,
        request: {},
        expectedStatus: 200,
        expectedBody: {
          data: [
            {
              provider: "google",
              accountId: "google_user_id_123",
              profile: { name: "Test User", email: "user@example.com" },
            },
          ],
        },
      },
      {
        name: "happy path — returns empty data array when no social accounts linked",
        auth: true,
        request: {},
        expectedStatus: 200,
        expectedBody: { data: [] },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {},
        expectedStatus: 401,
      },
    ],
  },

  // -------------------------------------------------------------------------
  // POST /better-auth/link-social — link a social account
  // -------------------------------------------------------------------------
  {
    method: "POST",
    path: "/better-auth/link-social",
    description: "Link a new social provider account to the authenticated user; redirects to OAuth",
    auth: true,
    cases: [
      {
        name: "happy path — redirects to Google OAuth to link account",
        auth: true,
        request: {
          body: { provider: "google" },
        },
        expectedStatus: 302,
      },
      {
        name: "happy path — redirects to GitHub OAuth to link account",
        auth: true,
        request: {
          body: { provider: "github" },
        },
        expectedStatus: 302,
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          body: { provider: "google" },
        },
        expectedStatus: 401,
      },
      {
        name: "validation error — unsupported provider returns 400",
        auth: true,
        request: {
          body: { provider: "twitter" },
        },
        expectedStatus: 400,
      },
      {
        name: "validation error — missing provider returns 400",
        auth: true,
        request: {
          body: {},
        },
        expectedStatus: 400,
      },
    ],
  },

  // -------------------------------------------------------------------------
  // POST /better-auth/unlink-account — unlink a social account
  // -------------------------------------------------------------------------
  {
    method: "POST",
    path: "/better-auth/unlink-account",
    description: "Remove a linked social provider account from the authenticated user",
    auth: true,
    cases: [
      {
        name: "happy path — successfully unlinks specified social account",
        auth: true,
        request: {
          body: {
            providerId: "google",
            accountId: "google_user_id_123",
          },
        },
        expectedStatus: 200,
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          body: {
            providerId: "google",
            accountId: "google_user_id_123",
          },
        },
        expectedStatus: 401,
      },
      {
        name: "validation error — missing providerId returns 400",
        auth: true,
        request: {
          body: { accountId: "google_user_id_123" },
        },
        expectedStatus: 400,
      },
      {
        name: "validation error — missing accountId returns 400",
        auth: true,
        request: {
          body: { providerId: "google" },
        },
        expectedStatus: 400,
      },
      {
        name: "not found — unlinking a non-linked account returns 404",
        auth: true,
        request: {
          body: {
            providerId: "github",
            accountId: "nonexistent_id",
          },
        },
        expectedStatus: 404,
      },
    ],
  },

  // -------------------------------------------------------------------------
  // GET /better-auth/get-providers — list available auth providers
  // -------------------------------------------------------------------------
  {
    method: "GET",
    path: "/better-auth/get-providers",
    description:
      "Return all available auth providers (Google, GitHub, Apple, etc.) with branding metadata",
    auth: false,
    cases: [
      {
        name: "happy path — returns provider map with branding details",
        auth: false,
        request: {},
        expectedStatus: 200,
        expectedBody: {
          google: {
            name: "Google",
            id: "google",
            color: "#4285F4",
            icon: "<svg-string>",
            icon64: "<base64-string>",
          },
        },
      },
    ],
  },

  // -------------------------------------------------------------------------
  // POST /better-auth/delete-user-custom — delete account (custom plugin)
  // -------------------------------------------------------------------------
  {
    method: "POST",
    path: "/better-auth/delete-user-custom",
    description:
      "Permanently delete the authenticated user's account; requires TOTP confirmation if 2FA is enabled",
    auth: true,
    cases: [
      {
        name: "happy path — deletes account (no 2FA enabled)",
        auth: true,
        request: {
          body: {},
        },
        expectedStatus: 200,
      },
      {
        name: "happy path — deletes account with valid TOTPCode when 2FA is enabled",
        auth: true,
        request: {
          body: { TOTPCode: "123456" },
        },
        expectedStatus: 200,
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          body: {},
        },
        expectedStatus: 401,
      },
      {
        name: "validation error — invalid TOTP code when 2FA is enabled returns 400",
        auth: true,
        request: {
          body: { TOTPCode: "000000" },
        },
        expectedStatus: 400,
      },
    ],
  },
]
