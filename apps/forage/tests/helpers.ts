import app from "../src/index"

// Type for mock session
export interface MockSession {
  user: {
    id: string
    name: string
    email: string
    emailVerified: boolean
    image: string | null
    handle: string | null
    bio: string | null
    website: string | null
    socialLinks: string | null
    role: string
    suspended: boolean
    deleted: boolean
    isAnonymous: boolean
    twoFactorEnabled: boolean
    createdAt: Date
    updatedAt: Date
  }
  session: {
    id: string
    userId: string
    expiresAt: Date
    token: string
    ipAddress: string | null
    userAgent: string | null
  }
}

// Default test user session
export const TEST_SESSION: MockSession = {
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
    createdAt: new Date("2026-06-24T00:00:00.000Z"),
    updatedAt: new Date("2026-06-24T00:00:00.000Z"),
  },
  session: {
    id: "test-session-id",
    userId: "test-user-id",
    expiresAt: new Date("2026-07-24T00:00:00.000Z"),
    token: "test-session-token",
    ipAddress: "127.0.0.1",
    userAgent: "vitest",
  },
}

/**
 * Make a request to the Hono app with optional auth.
 * Uses app.request() for in-process testing (no real HTTP server).
 */
export async function makeRequest(
  method: string,
  path: string,
  options?: {
    body?: any
    headers?: Record<string, string>
    query?: Record<string, any>
    auth?: boolean
  },
): Promise<Response> {
  const { body, headers = {}, query, auth = false } = options ?? {}

  // Build URL with query params
  let url = `http://localhost${path}`
  if (query) {
    const params = new URLSearchParams()
    for (const [key, value] of Object.entries(query)) {
      if (Array.isArray(value)) {
        for (const v of value) params.append(key, String(v))
      } else if (value !== undefined) {
        params.append(key, String(value))
      }
    }
    const qs = params.toString()
    if (qs) url += `?${qs}`
  }

  // Set auth cookie if needed
  const reqHeaders: Record<string, string> = { ...headers }
  if (auth) {
    reqHeaders["cookie"] = "better-auth.session_token=test-session-token"
  }

  const init: RequestInit = {
    method: method.toUpperCase(),
    headers: reqHeaders,
  }

  if (body !== undefined && method.toUpperCase() !== "GET") {
    if (body instanceof FormData) {
      init.body = body
    } else {
      reqHeaders["content-type"] = "application/json"
      init.body = JSON.stringify(body)
    }
  }

  return app.request(url, init)
}

/**
 * Shorthand to make a request and parse JSON response
 */
export async function makeJsonRequest(
  method: string,
  path: string,
  options?: {
    body?: any
    headers?: Record<string, string>
    query?: Record<string, any>
    auth?: boolean
  },
): Promise<{ status: number; body: any }> {
  const res = await makeRequest(method, path, options)
  const resBody = await res.json().catch(() => null)
  return { status: res.status, body: resBody }
}
