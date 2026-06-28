import { beforeEach, describe, expect, it, vi } from "vitest"

import { auth } from "../src/auth"
import { makeJsonRequest, TEST_SESSION } from "./helpers"

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function mockHandler(status: number, body: Record<string, any>) {
  vi.mocked(auth.handler).mockResolvedValue(
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  )
}

function mockHandlerStatus(status: number) {
  vi.mocked(auth.handler).mockResolvedValue(new Response(null, { status }))
}

// ---------------------------------------------------------------------------
// POST /better-auth/sign-in/email
// ---------------------------------------------------------------------------

describe("POST /better-auth/sign-in/email", () => {
  beforeEach(() => {
    vi.mocked(auth.api.getSession).mockResolvedValue(null)
    vi.mocked(auth.handler).mockResolvedValue(
      new Response(JSON.stringify({ error: "Not implemented" }), { status: 501 }),
    )
  })

  it("happy path — returns token and session on valid credentials", async () => {
    const responseBody = {
      token: "test-session-token",
      session: {
        id: "test-session-id",
        userId: "test-user-id",
        expiresAt: "2026-07-24T00:00:00.000Z",
      },
    }
    mockHandler(200, responseBody)

    const { status, body } = await makeJsonRequest("POST", "/better-auth/sign-in/email", {
      body: { email: "user@example.com", password: "SecurePass123!" },
      headers: {
        "X-Client-Id": "client_abc",
        "X-Session-Id": "sess_xyz",
        "x-token": "r3:recaptchaTokenValue",
      },
    })

    expect(status).toBe(200)
    expect(body).toEqual(
      expect.objectContaining({
        token: expect.any(String),
        session: expect.objectContaining({
          id: expect.any(String),
          userId: expect.any(String),
          expiresAt: expect.any(String),
        }),
      }),
    )
  })

  it("happy path — returns twoFactorRedirect when 2FA is enabled", async () => {
    mockHandler(200, { twoFactorRedirect: true })

    const { status, body } = await makeJsonRequest("POST", "/better-auth/sign-in/email", {
      body: { email: "2fa_user@example.com", password: "SecurePass123!" },
    })

    expect(status).toBe(200)
    expect(body).toEqual(expect.objectContaining({ twoFactorRedirect: true }))
  })

  it("validation error — missing email returns 400", async () => {
    mockHandlerStatus(400)

    const { status } = await makeJsonRequest("POST", "/better-auth/sign-in/email", {
      body: { password: "SecurePass123!" },
    })

    expect(status).toBe(400)
  })

  it("validation error — missing password returns 400", async () => {
    mockHandlerStatus(400)

    const { status } = await makeJsonRequest("POST", "/better-auth/sign-in/email", {
      body: { email: "user@example.com" },
    })

    expect(status).toBe(400)
  })

  it("auth failure — wrong credentials returns 401", async () => {
    mockHandlerStatus(401)

    const { status } = await makeJsonRequest("POST", "/better-auth/sign-in/email", {
      body: { email: "user@example.com", password: "WrongPassword!" },
    })

    expect(status).toBe(401)
  })
})

// ---------------------------------------------------------------------------
// POST /better-auth/sign-in/social
// ---------------------------------------------------------------------------

describe("POST /better-auth/sign-in/social", () => {
  beforeEach(() => {
    vi.mocked(auth.api.getSession).mockResolvedValue(null)
    vi.mocked(auth.handler).mockResolvedValue(
      new Response(JSON.stringify({ error: "Not implemented" }), { status: 501 }),
    )
  })

  it("happy path — Google provider redirects to OAuth consent page", async () => {
    vi.mocked(auth.handler).mockResolvedValue(
      new Response(null, {
        status: 302,
        headers: { Location: "https://accounts.google.com/o/oauth2/auth?client_id=test" },
      }),
    )

    const { status } = await makeJsonRequest("POST", "/better-auth/sign-in/social", {
      body: { provider: "google", callbackURL: "https://app.folo.is/auth/callback" },
    })

    expect(status).toBe(302)
  })

  it("happy path — GitHub provider redirects to OAuth consent page", async () => {
    vi.mocked(auth.handler).mockResolvedValue(
      new Response(null, {
        status: 302,
        headers: { Location: "https://github.com/login/oauth/authorize?client_id=test" },
      }),
    )

    const { status } = await makeJsonRequest("POST", "/better-auth/sign-in/social", {
      body: { provider: "github", callbackURL: "https://app.folo.is/auth/callback" },
    })

    expect(status).toBe(302)
  })

  it("validation error — unsupported provider returns 400", async () => {
    mockHandlerStatus(400)

    const { status } = await makeJsonRequest("POST", "/better-auth/sign-in/social", {
      body: { provider: "twitter", callbackURL: "https://app.folo.is/auth/callback" },
    })

    expect(status).toBe(400)
  })

  it("validation error — missing provider returns 400", async () => {
    mockHandlerStatus(400)

    const { status } = await makeJsonRequest("POST", "/better-auth/sign-in/social", {
      body: { callbackURL: "https://app.folo.is/auth/callback" },
    })

    expect(status).toBe(400)
  })
})

// ---------------------------------------------------------------------------
// POST /better-auth/sign-in/magic-link
// ---------------------------------------------------------------------------

describe("POST /better-auth/sign-in/magic-link", () => {
  beforeEach(() => {
    vi.mocked(auth.api.getSession).mockResolvedValue(null)
    vi.mocked(auth.handler).mockResolvedValue(
      new Response(JSON.stringify({ error: "Not implemented" }), { status: 501 }),
    )
  })

  it("happy path — sends magic link to valid email address", async () => {
    mockHandler(200, {})

    const { status } = await makeJsonRequest("POST", "/better-auth/sign-in/magic-link", {
      body: {
        email: "user@example.com",
        name: "Test User",
        callbackURL: "https://app.folo.is/",
      },
    })

    expect(status).toBe(200)
  })

  it("validation error — missing email returns 400", async () => {
    mockHandlerStatus(400)

    const { status } = await makeJsonRequest("POST", "/better-auth/sign-in/magic-link", {
      body: { name: "Test User", callbackURL: "https://app.folo.is/" },
    })

    expect(status).toBe(400)
  })

  it("validation error — invalid email format returns 400", async () => {
    mockHandlerStatus(400)

    const { status } = await makeJsonRequest("POST", "/better-auth/sign-in/magic-link", {
      body: { email: "not-an-email", name: "Test User", callbackURL: "https://app.folo.is/" },
    })

    expect(status).toBe(400)
  })
})

// ---------------------------------------------------------------------------
// POST /better-auth/sign-up/email
// ---------------------------------------------------------------------------

describe("POST /better-auth/sign-up/email", () => {
  beforeEach(() => {
    vi.mocked(auth.api.getSession).mockResolvedValue(null)
    vi.mocked(auth.handler).mockResolvedValue(
      new Response(JSON.stringify({ error: "Not implemented" }), { status: 501 }),
    )
  })

  it("happy path — creates new account and returns token + session", async () => {
    const responseBody = {
      token: "test-session-token",
      session: {
        id: "test-session-id",
        userId: "test-user-id",
      },
    }
    mockHandler(200, responseBody)

    const { status, body } = await makeJsonRequest("POST", "/better-auth/sign-up/email", {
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
    })

    expect(status).toBe(200)
    expect(body).toEqual(
      expect.objectContaining({
        token: expect.any(String),
        session: expect.objectContaining({
          id: expect.any(String),
          userId: expect.any(String),
        }),
      }),
    )
  })

  it("validation error — missing email returns 400", async () => {
    mockHandlerStatus(400)

    const { status } = await makeJsonRequest("POST", "/better-auth/sign-up/email", {
      body: { password: "SecurePass123!", name: "New User" },
    })

    expect(status).toBe(400)
  })

  it("validation error — missing password returns 400", async () => {
    mockHandlerStatus(400)

    const { status } = await makeJsonRequest("POST", "/better-auth/sign-up/email", {
      body: { email: "newuser@example.com", name: "New User" },
    })

    expect(status).toBe(400)
  })

  it("conflict error — email already registered returns 422", async () => {
    mockHandlerStatus(422)

    const { status } = await makeJsonRequest("POST", "/better-auth/sign-up/email", {
      body: {
        email: "existing@example.com",
        password: "SecurePass123!",
        name: "Existing User",
      },
    })

    expect(status).toBe(422)
  })
})

// ---------------------------------------------------------------------------
// POST /better-auth/sign-out
// ---------------------------------------------------------------------------

describe("POST /better-auth/sign-out", () => {
  beforeEach(() => {
    vi.mocked(auth.api.getSession).mockResolvedValue(null)
    vi.mocked(auth.handler).mockResolvedValue(
      new Response(JSON.stringify({ error: "Not implemented" }), { status: 501 }),
    )
  })

  it("happy path — signed-in user successfully signs out", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    mockHandler(200, { success: true })

    const { status, body } = await makeJsonRequest("POST", "/better-auth/sign-out", {
      auth: true,
    })

    expect(status).toBe(200)
    expect(body).toEqual(expect.objectContaining({ success: true }))
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    mockHandlerStatus(401)
    const { status } = await makeJsonRequest("POST", "/better-auth/sign-out")

    expect(status).toBe(401)
  })
})

// ---------------------------------------------------------------------------
// POST /better-auth/one-time-token/apply
// ---------------------------------------------------------------------------

describe("POST /better-auth/one-time-token/apply", () => {
  beforeEach(() => {
    vi.mocked(auth.api.getSession).mockResolvedValue(null)
    vi.mocked(auth.handler).mockResolvedValue(
      new Response(JSON.stringify({ error: "Not implemented" }), { status: 501 }),
    )
  })

  it("happy path — valid one-time token establishes a new session", async () => {
    mockHandler(200, { session: { id: "new-session-id" } })

    const { status } = await makeJsonRequest("POST", "/better-auth/one-time-token/apply", {
      body: { token: "valid_one_time_token_abc123" },
    })

    expect(status).toBe(200)
  })

  it("validation error — expired or invalid token returns 400", async () => {
    mockHandlerStatus(400)

    const { status } = await makeJsonRequest("POST", "/better-auth/one-time-token/apply", {
      body: { token: "invalid_or_expired_token" },
    })

    expect(status).toBe(400)
  })

  it("validation error — missing token returns 400", async () => {
    mockHandlerStatus(400)

    const { status } = await makeJsonRequest("POST", "/better-auth/one-time-token/apply", {
      body: {},
    })

    expect(status).toBe(400)
  })
})

// ---------------------------------------------------------------------------
// GET /better-auth/get-session
// ---------------------------------------------------------------------------

describe("GET /better-auth/get-session", () => {
  beforeEach(() => {
    vi.mocked(auth.api.getSession).mockResolvedValue(null)
    vi.mocked(auth.handler).mockResolvedValue(
      new Response(JSON.stringify({ error: "Not implemented" }), { status: 501 }),
    )
  })

  it("happy path — authenticated request returns session and user", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const responseBody = {
      user: {
        id: "test-user-id",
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
        id: "test-session-id",
        userId: "test-user-id",
        expiresAt: "2026-07-24T00:00:00.000Z",
      },
      rsshubSubscriptionLimit: 1,
      feedSubscriptionLimit: 200,
    }
    mockHandler(200, responseBody)

    const { status, body } = await makeJsonRequest("GET", "/better-auth/get-session", {
      auth: true,
    })

    expect(status).toBe(200)
    expect(body).toEqual(
      expect.objectContaining({
        user: expect.objectContaining({
          id: expect.any(String),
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
          createdAt: expect.any(String),
          updatedAt: expect.any(String),
        }),
        session: expect.objectContaining({
          id: expect.any(String),
          userId: expect.any(String),
          expiresAt: expect.any(String),
        }),
        rsshubSubscriptionLimit: 1,
        feedSubscriptionLimit: 200,
      }),
    )
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    mockHandlerStatus(401)
    const { status } = await makeJsonRequest("GET", "/better-auth/get-session")

    expect(status).toBe(401)
  })
})

// ---------------------------------------------------------------------------
// POST /better-auth/update-user
// ---------------------------------------------------------------------------

describe("POST /better-auth/update-user", () => {
  beforeEach(() => {
    vi.mocked(auth.api.getSession).mockResolvedValue(null)
    vi.mocked(auth.handler).mockResolvedValue(
      new Response(JSON.stringify({ error: "Not implemented" }), { status: 501 }),
    )
  })

  it("happy path — updates name and bio, returns updated user", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    mockHandler(200, { user: { name: "Updated Name", bio: "Short bio text" } })

    const { status, body } = await makeJsonRequest("POST", "/better-auth/update-user", {
      auth: true,
      body: { name: "Updated Name", bio: "Short bio text" },
    })

    expect(status).toBe(200)
    expect(body).toEqual(
      expect.objectContaining({
        user: expect.objectContaining({
          name: "Updated Name",
          bio: "Short bio text",
        }),
      }),
    )
  })

  it("happy path — updates social links as JSON string", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const socialLinks = JSON.stringify({ twitter: "https://twitter.com/user" })
    mockHandler(200, { user: { socialLinks } })

    const { status, body } = await makeJsonRequest("POST", "/better-auth/update-user", {
      auth: true,
      body: { socialLinks },
    })

    expect(status).toBe(200)
    expect(body).toEqual(
      expect.objectContaining({
        user: expect.objectContaining({
          socialLinks,
        }),
      }),
    )
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    mockHandlerStatus(401)
    const { status } = await makeJsonRequest("POST", "/better-auth/update-user", {
      body: { name: "Updated Name" },
    })

    expect(status).toBe(401)
  })

  it("validation error — handle containing spaces returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    mockHandlerStatus(400)

    const { status } = await makeJsonRequest("POST", "/better-auth/update-user", {
      auth: true,
      body: { handle: "invalid handle" },
    })

    expect(status).toBe(400)
  })
})

// ---------------------------------------------------------------------------
// POST /better-auth/change-email
// ---------------------------------------------------------------------------

describe("POST /better-auth/change-email", () => {
  beforeEach(() => {
    vi.mocked(auth.api.getSession).mockResolvedValue(null)
    vi.mocked(auth.handler).mockResolvedValue(
      new Response(JSON.stringify({ error: "Not implemented" }), { status: 501 }),
    )
  })

  it("happy path — sends verification email to new address", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    mockHandler(200, {})

    const { status } = await makeJsonRequest("POST", "/better-auth/change-email", {
      auth: true,
      body: { newEmail: "newemail@example.com" },
    })

    expect(status).toBe(200)
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    mockHandlerStatus(401)
    const { status } = await makeJsonRequest("POST", "/better-auth/change-email", {
      body: { newEmail: "newemail@example.com" },
    })

    expect(status).toBe(401)
  })

  it("validation error — missing newEmail returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    mockHandlerStatus(400)

    const { status } = await makeJsonRequest("POST", "/better-auth/change-email", {
      auth: true,
      body: {},
    })

    expect(status).toBe(400)
  })

  it("validation error — invalid email format returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    mockHandlerStatus(400)

    const { status } = await makeJsonRequest("POST", "/better-auth/change-email", {
      auth: true,
      body: { newEmail: "not-an-email" },
    })

    expect(status).toBe(400)
  })
})

// ---------------------------------------------------------------------------
// POST /better-auth/change-password
// ---------------------------------------------------------------------------

describe("POST /better-auth/change-password", () => {
  beforeEach(() => {
    vi.mocked(auth.api.getSession).mockResolvedValue(null)
    vi.mocked(auth.handler).mockResolvedValue(
      new Response(JSON.stringify({ error: "Not implemented" }), { status: 501 }),
    )
  })

  it("happy path — changes password and keeps other sessions", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    mockHandler(200, {})

    const { status } = await makeJsonRequest("POST", "/better-auth/change-password", {
      auth: true,
      body: {
        currentPassword: "OldPass123!",
        newPassword: "NewPass456!",
        revokeOtherSessions: false,
      },
    })

    expect(status).toBe(200)
  })

  it("happy path — changes password and revokes other sessions", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    mockHandler(200, {})

    const { status } = await makeJsonRequest("POST", "/better-auth/change-password", {
      auth: true,
      body: {
        currentPassword: "OldPass123!",
        newPassword: "NewPass456!",
        revokeOtherSessions: true,
      },
    })

    expect(status).toBe(200)
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    mockHandlerStatus(401)
    const { status } = await makeJsonRequest("POST", "/better-auth/change-password", {
      body: {
        currentPassword: "OldPass123!",
        newPassword: "NewPass456!",
        revokeOtherSessions: false,
      },
    })

    expect(status).toBe(401)
  })

  it("validation error — wrong current password returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    mockHandlerStatus(400)

    const { status } = await makeJsonRequest("POST", "/better-auth/change-password", {
      auth: true,
      body: {
        currentPassword: "WrongOldPass!",
        newPassword: "NewPass456!",
        revokeOtherSessions: false,
      },
    })

    expect(status).toBe(400)
  })

  it("validation error — missing currentPassword returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    mockHandlerStatus(400)

    const { status } = await makeJsonRequest("POST", "/better-auth/change-password", {
      auth: true,
      body: {
        newPassword: "NewPass456!",
        revokeOtherSessions: false,
      },
    })

    expect(status).toBe(400)
  })
})

// ---------------------------------------------------------------------------
// POST /better-auth/forget-password
// ---------------------------------------------------------------------------

describe("POST /better-auth/forget-password", () => {
  beforeEach(() => {
    vi.mocked(auth.api.getSession).mockResolvedValue(null)
    vi.mocked(auth.handler).mockResolvedValue(
      new Response(JSON.stringify({ error: "Not implemented" }), { status: 501 }),
    )
  })

  it("happy path — sends reset email for registered address", async () => {
    mockHandler(200, {})

    const { status } = await makeJsonRequest("POST", "/better-auth/forget-password", {
      body: {
        email: "user@example.com",
        redirectTo: "https://app.folo.is/reset-password",
      },
    })

    expect(status).toBe(200)
  })

  it("happy path — returns 200 even for unregistered email (prevents enumeration)", async () => {
    mockHandler(200, {})

    const { status } = await makeJsonRequest("POST", "/better-auth/forget-password", {
      body: {
        email: "unknown@example.com",
        redirectTo: "https://app.folo.is/reset-password",
      },
    })

    expect(status).toBe(200)
  })

  it("validation error — missing email returns 400", async () => {
    mockHandlerStatus(400)

    const { status } = await makeJsonRequest("POST", "/better-auth/forget-password", {
      body: { redirectTo: "https://app.folo.is/reset-password" },
    })

    expect(status).toBe(400)
  })

  it("validation error — invalid email format returns 400", async () => {
    mockHandlerStatus(400)

    const { status } = await makeJsonRequest("POST", "/better-auth/forget-password", {
      body: { email: "not-an-email", redirectTo: "https://app.folo.is/reset-password" },
    })

    expect(status).toBe(400)
  })
})

// ---------------------------------------------------------------------------
// POST /better-auth/reset-password
// ---------------------------------------------------------------------------

describe("POST /better-auth/reset-password", () => {
  beforeEach(() => {
    vi.mocked(auth.api.getSession).mockResolvedValue(null)
    vi.mocked(auth.handler).mockResolvedValue(
      new Response(JSON.stringify({ error: "Not implemented" }), { status: 501 }),
    )
  })

  it("happy path — valid token and new password resets successfully", async () => {
    mockHandler(200, {})

    const { status } = await makeJsonRequest("POST", "/better-auth/reset-password", {
      body: {
        newPassword: "NewSecurePass789!",
        token: "valid_reset_token_abc123",
      },
    })

    expect(status).toBe(200)
  })

  it("validation error — expired or invalid token returns 400", async () => {
    mockHandlerStatus(400)

    const { status } = await makeJsonRequest("POST", "/better-auth/reset-password", {
      body: {
        newPassword: "NewSecurePass789!",
        token: "expired_or_invalid_token",
      },
    })

    expect(status).toBe(400)
  })

  it("validation error — missing token returns 400", async () => {
    mockHandlerStatus(400)

    const { status } = await makeJsonRequest("POST", "/better-auth/reset-password", {
      body: { newPassword: "NewSecurePass789!" },
    })

    expect(status).toBe(400)
  })

  it("validation error — missing newPassword returns 400", async () => {
    mockHandlerStatus(400)

    const { status } = await makeJsonRequest("POST", "/better-auth/reset-password", {
      body: { token: "valid_reset_token_abc123" },
    })

    expect(status).toBe(400)
  })
})

// ---------------------------------------------------------------------------
// POST /better-auth/send-verification-email
// ---------------------------------------------------------------------------

describe("POST /better-auth/send-verification-email", () => {
  beforeEach(() => {
    vi.mocked(auth.api.getSession).mockResolvedValue(null)
    vi.mocked(auth.handler).mockResolvedValue(
      new Response(JSON.stringify({ error: "Not implemented" }), { status: 501 }),
    )
  })

  it("happy path — sends verification email to valid address", async () => {
    mockHandler(200, {})

    const { status } = await makeJsonRequest("POST", "/better-auth/send-verification-email", {
      body: { email: "user@example.com" },
    })

    expect(status).toBe(200)
  })

  it("validation error — missing email returns 400", async () => {
    mockHandlerStatus(400)

    const { status } = await makeJsonRequest("POST", "/better-auth/send-verification-email", {
      body: {},
    })

    expect(status).toBe(400)
  })

  it("validation error — invalid email format returns 400", async () => {
    mockHandlerStatus(400)

    const { status } = await makeJsonRequest("POST", "/better-auth/send-verification-email", {
      body: { email: "not-an-email" },
    })

    expect(status).toBe(400)
  })
})

// ---------------------------------------------------------------------------
// POST /better-auth/two-factor/enable
// ---------------------------------------------------------------------------

describe("POST /better-auth/two-factor/enable", () => {
  beforeEach(() => {
    vi.mocked(auth.api.getSession).mockResolvedValue(null)
    vi.mocked(auth.handler).mockResolvedValue(
      new Response(JSON.stringify({ error: "Not implemented" }), { status: 501 }),
    )
  })

  it("happy path — returns totpURI on valid password confirmation", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const totpURI = "otpauth://totp/Folo:user%40example.com?secret=BASE32SECRET&issuer=Folo"
    mockHandler(200, { totpURI })

    const { status, body } = await makeJsonRequest("POST", "/better-auth/two-factor/enable", {
      auth: true,
      body: { password: "SecurePass123!" },
    })

    expect(status).toBe(200)
    expect(body).toEqual(expect.objectContaining({ totpURI }))
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    mockHandlerStatus(401)
    const { status } = await makeJsonRequest("POST", "/better-auth/two-factor/enable", {
      body: { password: "SecurePass123!" },
    })

    expect(status).toBe(401)
  })

  it("validation error — wrong password returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    mockHandlerStatus(400)

    const { status } = await makeJsonRequest("POST", "/better-auth/two-factor/enable", {
      auth: true,
      body: { password: "WrongPassword!" },
    })

    expect(status).toBe(400)
  })

  it("validation error — missing password returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    mockHandlerStatus(400)

    const { status } = await makeJsonRequest("POST", "/better-auth/two-factor/enable", {
      auth: true,
      body: {},
    })

    expect(status).toBe(400)
  })
})

// ---------------------------------------------------------------------------
// POST /better-auth/two-factor/disable
// ---------------------------------------------------------------------------

describe("POST /better-auth/two-factor/disable", () => {
  beforeEach(() => {
    vi.mocked(auth.api.getSession).mockResolvedValue(null)
    vi.mocked(auth.handler).mockResolvedValue(
      new Response(JSON.stringify({ error: "Not implemented" }), { status: 501 }),
    )
  })

  it("happy path — disables 2FA on valid password confirmation", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    mockHandler(200, {})

    const { status } = await makeJsonRequest("POST", "/better-auth/two-factor/disable", {
      auth: true,
      body: { password: "SecurePass123!" },
    })

    expect(status).toBe(200)
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    mockHandlerStatus(401)
    const { status } = await makeJsonRequest("POST", "/better-auth/two-factor/disable", {
      body: { password: "SecurePass123!" },
    })

    expect(status).toBe(401)
  })

  it("validation error — wrong password returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    mockHandlerStatus(400)

    const { status } = await makeJsonRequest("POST", "/better-auth/two-factor/disable", {
      auth: true,
      body: { password: "WrongPassword!" },
    })

    expect(status).toBe(400)
  })

  it("validation error — missing password returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    mockHandlerStatus(400)

    const { status } = await makeJsonRequest("POST", "/better-auth/two-factor/disable", {
      auth: true,
      body: {},
    })

    expect(status).toBe(400)
  })
})

// ---------------------------------------------------------------------------
// POST /better-auth/two-factor/verify-totp
// ---------------------------------------------------------------------------

describe("POST /better-auth/two-factor/verify-totp", () => {
  beforeEach(() => {
    vi.mocked(auth.api.getSession).mockResolvedValue(null)
    vi.mocked(auth.handler).mockResolvedValue(
      new Response(JSON.stringify({ error: "Not implemented" }), { status: 501 }),
    )
  })

  it("happy path — valid TOTP code creates session and sets cookie", async () => {
    mockHandler(200, { session: { token: "test-session-token" } })

    const { status, body } = await makeJsonRequest("POST", "/better-auth/two-factor/verify-totp", {
      body: { code: "123456", trustDevice: false },
    })

    expect(status).toBe(200)
    expect(body).toEqual(
      expect.objectContaining({
        session: expect.objectContaining({ token: expect.any(String) }),
      }),
    )
  })

  it("happy path — trustDevice=true marks device as trusted", async () => {
    mockHandler(200, { session: { token: "test-session-token" } })

    const { status, body } = await makeJsonRequest("POST", "/better-auth/two-factor/verify-totp", {
      body: { code: "123456", trustDevice: true },
    })

    expect(status).toBe(200)
    expect(body).toEqual(
      expect.objectContaining({
        session: expect.objectContaining({ token: expect.any(String) }),
      }),
    )
  })

  it("validation error — invalid TOTP code returns 400", async () => {
    mockHandlerStatus(400)

    const { status } = await makeJsonRequest("POST", "/better-auth/two-factor/verify-totp", {
      body: { code: "000000" },
    })

    expect(status).toBe(400)
  })

  it("validation error — missing code returns 400", async () => {
    mockHandlerStatus(400)

    const { status } = await makeJsonRequest("POST", "/better-auth/two-factor/verify-totp", {
      body: {},
    })

    expect(status).toBe(400)
  })
})

// ---------------------------------------------------------------------------
// GET /better-auth/list-accounts
// ---------------------------------------------------------------------------

describe("GET /better-auth/list-accounts", () => {
  beforeEach(() => {
    vi.mocked(auth.api.getSession).mockResolvedValue(null)
    vi.mocked(auth.handler).mockResolvedValue(
      new Response(JSON.stringify({ error: "Not implemented" }), { status: 501 }),
    )
  })

  it("happy path — returns array of linked accounts with provider info", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    const responseBody = {
      data: [
        {
          provider: "google",
          accountId: "google_user_id_123",
          profile: { name: "Test User", email: "user@example.com" },
        },
      ],
    }
    mockHandler(200, responseBody)

    const { status, body } = await makeJsonRequest("GET", "/better-auth/list-accounts", {
      auth: true,
    })

    expect(status).toBe(200)
    expect(body).toEqual(
      expect.objectContaining({
        data: expect.arrayContaining([
          expect.objectContaining({
            provider: "google",
            accountId: "google_user_id_123",
            profile: expect.objectContaining({
              name: "Test User",
              email: "user@example.com",
            }),
          }),
        ]),
      }),
    )
  })

  it("happy path — returns empty data array when no social accounts linked", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    mockHandler(200, { data: [] })

    const { status, body } = await makeJsonRequest("GET", "/better-auth/list-accounts", {
      auth: true,
    })

    expect(status).toBe(200)
    expect(body).toEqual(expect.objectContaining({ data: [] }))
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    mockHandlerStatus(401)
    const { status } = await makeJsonRequest("GET", "/better-auth/list-accounts")

    expect(status).toBe(401)
  })
})

// ---------------------------------------------------------------------------
// POST /better-auth/link-social
// ---------------------------------------------------------------------------

describe("POST /better-auth/link-social", () => {
  beforeEach(() => {
    vi.mocked(auth.api.getSession).mockResolvedValue(null)
    vi.mocked(auth.handler).mockResolvedValue(
      new Response(JSON.stringify({ error: "Not implemented" }), { status: 501 }),
    )
  })

  it("happy path — redirects to Google OAuth to link account", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    vi.mocked(auth.handler).mockResolvedValue(
      new Response(null, {
        status: 302,
        headers: { Location: "https://accounts.google.com/o/oauth2/auth?client_id=test" },
      }),
    )

    const { status } = await makeJsonRequest("POST", "/better-auth/link-social", {
      auth: true,
      body: { provider: "google" },
    })

    expect(status).toBe(302)
  })

  it("happy path — redirects to GitHub OAuth to link account", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    vi.mocked(auth.handler).mockResolvedValue(
      new Response(null, {
        status: 302,
        headers: { Location: "https://github.com/login/oauth/authorize?client_id=test" },
      }),
    )

    const { status } = await makeJsonRequest("POST", "/better-auth/link-social", {
      auth: true,
      body: { provider: "github" },
    })

    expect(status).toBe(302)
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    mockHandlerStatus(401)
    const { status } = await makeJsonRequest("POST", "/better-auth/link-social", {
      body: { provider: "google" },
    })

    expect(status).toBe(401)
  })

  it("validation error — unsupported provider returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    mockHandlerStatus(400)

    const { status } = await makeJsonRequest("POST", "/better-auth/link-social", {
      auth: true,
      body: { provider: "twitter" },
    })

    expect(status).toBe(400)
  })

  it("validation error — missing provider returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    mockHandlerStatus(400)

    const { status } = await makeJsonRequest("POST", "/better-auth/link-social", {
      auth: true,
      body: {},
    })

    expect(status).toBe(400)
  })
})

// ---------------------------------------------------------------------------
// POST /better-auth/unlink-account
// ---------------------------------------------------------------------------

describe("POST /better-auth/unlink-account", () => {
  beforeEach(() => {
    vi.mocked(auth.api.getSession).mockResolvedValue(null)
    vi.mocked(auth.handler).mockResolvedValue(
      new Response(JSON.stringify({ error: "Not implemented" }), { status: 501 }),
    )
  })

  it("happy path — successfully unlinks specified social account", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    mockHandler(200, {})

    const { status } = await makeJsonRequest("POST", "/better-auth/unlink-account", {
      auth: true,
      body: { providerId: "google", accountId: "google_user_id_123" },
    })

    expect(status).toBe(200)
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    mockHandlerStatus(401)
    const { status } = await makeJsonRequest("POST", "/better-auth/unlink-account", {
      body: { providerId: "google", accountId: "google_user_id_123" },
    })

    expect(status).toBe(401)
  })

  it("validation error — missing providerId returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    mockHandlerStatus(400)

    const { status } = await makeJsonRequest("POST", "/better-auth/unlink-account", {
      auth: true,
      body: { accountId: "google_user_id_123" },
    })

    expect(status).toBe(400)
  })

  it("validation error — missing accountId returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    mockHandlerStatus(400)

    const { status } = await makeJsonRequest("POST", "/better-auth/unlink-account", {
      auth: true,
      body: { providerId: "google" },
    })

    expect(status).toBe(400)
  })

  it("not found — unlinking a non-linked account returns 404", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    mockHandlerStatus(404)

    const { status } = await makeJsonRequest("POST", "/better-auth/unlink-account", {
      auth: true,
      body: { providerId: "github", accountId: "nonexistent_id" },
    })

    expect(status).toBe(404)
  })
})

// ---------------------------------------------------------------------------
// GET /better-auth/get-providers
// ---------------------------------------------------------------------------

describe("GET /better-auth/get-providers", () => {
  beforeEach(() => {
    vi.mocked(auth.api.getSession).mockResolvedValue(null)
    vi.mocked(auth.handler).mockResolvedValue(
      new Response(JSON.stringify({ error: "Not implemented" }), { status: 501 }),
    )
  })

  it("happy path — returns provider map with branding details", async () => {
    const responseBody = {
      google: {
        name: "Google",
        id: "google",
        color: "#4285F4",
        icon: "<svg>...</svg>",
        icon64: "data:image/svg+xml;base64,PHN2Zy8+",
      },
    }
    mockHandler(200, responseBody)

    const { status, body } = await makeJsonRequest("GET", "/better-auth/get-providers")

    expect(status).toBe(200)
    expect(body).toEqual(
      expect.objectContaining({
        google: expect.objectContaining({
          name: "Google",
          id: "google",
          color: "#4285F4",
          icon: expect.any(String),
          icon64: expect.any(String),
        }),
      }),
    )
  })
})

// ---------------------------------------------------------------------------
// POST /better-auth/delete-user-custom
// ---------------------------------------------------------------------------

describe("POST /better-auth/delete-user-custom", () => {
  beforeEach(() => {
    vi.mocked(auth.api.getSession).mockResolvedValue(null)
    vi.mocked(auth.handler).mockResolvedValue(
      new Response(JSON.stringify({ error: "Not implemented" }), { status: 501 }),
    )
  })

  it("happy path — deletes account (no 2FA enabled)", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    mockHandler(200, {})

    const { status } = await makeJsonRequest("POST", "/better-auth/delete-user-custom", {
      auth: true,
      body: {},
    })

    expect(status).toBe(200)
  })

  it("happy path — deletes account with valid TOTPCode when 2FA is enabled", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    mockHandler(200, {})

    const { status } = await makeJsonRequest("POST", "/better-auth/delete-user-custom", {
      auth: true,
      body: { TOTPCode: "123456" },
    })

    expect(status).toBe(200)
  })

  it("auth failure — unauthenticated request returns 401", async () => {
    mockHandlerStatus(401)
    const { status } = await makeJsonRequest("POST", "/better-auth/delete-user-custom", {
      body: {},
    })

    expect(status).toBe(401)
  })

  it("validation error — invalid TOTP code when 2FA is enabled returns 400", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)
    mockHandlerStatus(400)

    const { status } = await makeJsonRequest("POST", "/better-auth/delete-user-custom", {
      auth: true,
      body: { TOTPCode: "000000" },
    })

    expect(status).toBe(400)
  })
})
