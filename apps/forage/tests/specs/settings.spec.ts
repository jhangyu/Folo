import type { ApiEndpointSpec } from "./auth.spec"

/**
 * API specs for settings endpoints.
 * Source: docs/logs/2026-06-27/settings_respond.json (captured from production)
 * Route: /settings (apps/forage/src/routes/settings.ts)
 *
 * PATCH request body is a discriminated union on `tab` with a nested `payload` object:
 *   { tab: "appearance", payload: { wideMode?, customCSS?, uiTextSize?, ... } }
 *   { tab: "general",    payload: { summary?, autoGroup?, unreadOnly?, ... } }
 *   { tab: "ai",         payload: { shortcuts?: [...] } }
 *
 * GET response shape:  { code: 0, settings: { ai, appearance, general }, updated: { ai, appearance, general } }
 * PATCH response shape: { code: 0, settings: { [tab]: payload }, updated: { [tab]: "<ISO timestamp>" } }
 */
export const settingsSpecs: ApiEndpointSpec[] = [
  // ──────────────────────────────────────────────
  // GET /settings
  // ──────────────────────────────────────────────
  {
    method: "GET",
    path: "/settings",
    description: "Fetch all settings for the authenticated user",
    cases: [
      {
        name: "happy path — returns settings object with all tabs",
        auth: true,
        request: {},
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          settings: {
            ai: {},
            appearance: {},
            general: {},
          },
          updated: {
            ai: null,
            appearance: null,
            general: null,
          },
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
  // PATCH /settings
  // ──────────────────────────────────────────────
  {
    method: "PATCH",
    path: "/settings",
    description: "Update settings for a specific tab (appearance | general | ai)",
    cases: [
      {
        name: "happy path — update appearance tab settings",
        auth: true,
        request: {
          body: {
            tab: "appearance",
            payload: {
              wideMode: false,
              customCSS: "",
              uiTextSize: 16,
              entryColWidth: 356,
            },
          },
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          settings: {
            appearance: {
              wideMode: false,
              customCSS: "",
              uiTextSize: 16,
              entryColWidth: 356,
            },
          },
          updated: {
            appearance: "2026-06-27T00:00:00.000Z",
          },
        },
      },
      {
        name: "happy path — update general tab settings",
        auth: true,
        request: {
          body: {
            tab: "general",
            payload: {
              summary: false,
              autoGroup: true,
              unreadOnly: true,
              scrollMarkUnread: true,
            },
          },
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          settings: {
            general: {
              summary: false,
              autoGroup: true,
              unreadOnly: true,
              scrollMarkUnread: true,
            },
          },
          updated: {
            general: "2026-06-27T00:00:00.000Z",
          },
        },
      },
      {
        name: "happy path — update ai tab settings",
        auth: true,
        request: {
          body: {
            tab: "ai",
            payload: {
              shortcuts: [],
            },
          },
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          settings: {
            ai: {
              shortcuts: [],
            },
          },
          updated: {
            ai: "2026-06-27T00:00:00.000Z",
          },
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          body: {
            tab: "appearance",
            payload: { wideMode: true },
          },
        },
        expectedStatus: 401,
      },
      {
        name: "validation error — unknown tab value returns 400",
        auth: true,
        request: {
          body: {
            tab: "notifications",
            payload: {},
          },
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "Invalid request body",
        },
      },
      {
        name: "validation error — missing tab field returns 400",
        auth: true,
        request: {
          body: {
            payload: { wideMode: true },
          },
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "Invalid request body",
        },
      },
      {
        name: "validation error — payload is not an object returns 400",
        auth: true,
        request: {
          body: {
            tab: "appearance",
            payload: "not-an-object",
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
