import type { ApiEndpointSpec } from "./auth.spec"

/**
 * API specs for push notification (messaging) endpoints.
 * Source: docs/logs/2026-06-24/backend-api-requirements.md Section 17
 * Route: /messaging (apps/forage/src/routes/messaging.ts)
 *
 * POST /messaging/token  — register a push notification token
 * GET  /messaging/tokens — list registered tokens for the authenticated user
 * POST /messaging/test   — send a test push notification
 *
 * Token registration body: { token: string (min 1), channel: "web" | "ios" | "android" }
 * Test push body: { channel: string (min 1) }
 */
export const messagingSpecs: ApiEndpointSpec[] = [
  // ──────────────────────────────────────────────
  // POST /messaging/token
  // ──────────────────────────────────────────────
  {
    method: "POST",
    path: "/messaging/token",
    description: "Register a push notification token for the authenticated user",
    cases: [
      {
        name: "happy path — register web push token returns { registered: true }",
        auth: true,
        request: {
          body: {
            token: "fcm_web_token_abc123",
            channel: "web",
          },
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: { registered: true },
        },
      },
      {
        name: "happy path — register iOS push token",
        auth: true,
        request: {
          body: {
            token: "apns_ios_token_xyz789",
            channel: "ios",
          },
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: { registered: true },
        },
      },
      {
        name: "happy path — register Android push token",
        auth: true,
        request: {
          body: {
            token: "fcm_android_token_def456",
            channel: "android",
          },
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: { registered: true },
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          body: {
            token: "fcm_web_token_abc123",
            channel: "web",
          },
        },
        expectedStatus: 401,
      },
      {
        name: "validation error — missing token field returns 400",
        auth: true,
        request: {
          body: {
            channel: "web",
            // token is missing
          },
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "Invalid request body",
        },
      },
      {
        name: "validation error — missing channel field returns 400",
        auth: true,
        request: {
          body: {
            token: "fcm_web_token_abc123",
            // channel is missing
          },
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "Invalid request body",
        },
      },
      {
        name: "validation error — invalid channel value returns 400",
        auth: true,
        request: {
          body: {
            token: "some_token",
            channel: "desktop", // not in ["web", "ios", "android"]
          },
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "Invalid request body",
        },
      },
      {
        name: "validation error — empty token string returns 400",
        auth: true,
        request: {
          body: {
            token: "", // min length is 1
            channel: "web",
          },
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "Invalid request body",
        },
      },
    ],
  },

  // ──────────────────────────────────────────────
  // GET /messaging/tokens
  // ──────────────────────────────────────────────
  {
    method: "GET",
    path: "/messaging/tokens",
    description: "List all registered push tokens for the authenticated user",
    cases: [
      {
        name: "happy path — returns empty array when no tokens registered",
        auth: true,
        request: {},
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: [],
        },
      },
      {
        name: "happy path — returns array of token objects with token, channel, createdAt",
        auth: true,
        request: {},
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: [
            {
              token: "fcm_web_token_abc123",
              channel: "web",
              createdAt: "2026-06-24T00:00:00.000Z",
            },
          ],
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

  // ──────────────────────────────────────────────
  // POST /messaging/test
  // ──────────────────────────────────────────────
  {
    method: "POST",
    path: "/messaging/test",
    description: "Send a test push notification to a registered channel",
    cases: [
      {
        name: "happy path — sends test notification and returns { sent: true }",
        auth: true,
        request: {
          body: {
            channel: "web",
          },
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: { sent: true },
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          body: {
            channel: "web",
          },
        },
        expectedStatus: 401,
      },
      {
        name: "validation error — missing channel field returns 400",
        auth: true,
        request: {
          body: {}, // channel is missing
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "Invalid request body",
        },
      },
      {
        name: "validation error — empty channel string returns 400",
        auth: true,
        request: {
          body: {
            channel: "", // min length is 1
          },
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "Invalid request body",
        },
      },
    ],
  },
]
