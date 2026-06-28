import type { ApiEndpointSpec } from "./auth.spec"

/**
 * API specs for Analytics / Telemetry endpoints.
 * Source: docs/logs/2026-06-24/backend-api-requirements.md Section 18
 * Route: /data/analytics (apps/forage/src/routes/data.ts or similar)
 *
 * The analytics endpoint is a fire-and-forget GA4-like telemetry sink.
 * It accepts event batches and responds immediately with no meaningful body.
 *
 * Response envelope:
 *   success:  { code: 0, data: null }  (fire-and-forget, body may be empty)
 *   error:    { code: 400, message: "..." }
 */

export const analyticsSpecs: ApiEndpointSpec[] = [
  // -------------------------------------------------------------------------
  // POST /data/analytics — send GA4-like telemetry events
  // -------------------------------------------------------------------------
  {
    method: "POST",
    path: "/data/analytics",
    description:
      "Send a batch of GA4-compatible telemetry events; fire-and-forget, no auth required",
    auth: false,
    cases: [
      {
        name: "happy path — sends full event batch with client_id, user_id, events, and user_properties",
        auth: false,
        request: {
          body: {
            client_id: "client_abc123",
            user_id: "user_xyz456",
            events: [
              {
                name: "page_view",
                params: {
                  page_location: "https://app.folo.is/",
                  page_title: "Home",
                },
              },
            ],
            user_properties: {
              plan: { value: "free" },
            },
          },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: null,
        },
      },
      {
        name: "happy path — sends minimal event batch with only required fields",
        auth: false,
        request: {
          body: {
            client_id: "client_abc123",
            events: [
              {
                name: "app_open",
                params: {},
              },
            ],
          },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: null,
        },
      },
      {
        name: "happy path — sends multiple events in a single batch",
        auth: false,
        request: {
          body: {
            client_id: "client_abc123",
            user_id: "user_xyz456",
            events: [
              {
                name: "subscription_created",
                params: { feed_id: "feed_001", method: "url" },
              },
              {
                name: "entry_read",
                params: { entry_id: "entry_abc", feed_id: "feed_001" },
              },
            ],
          },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: null,
        },
      },
      {
        name: "auth failure — sending with invalid session still succeeds (public endpoint)",
        auth: false,
        request: {
          body: {
            client_id: "client_abc123",
            events: [{ name: "page_view", params: {} }],
          },
          headers: { Cookie: "" },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: null,
        },
      },
      {
        name: "validation error — missing required client_id returns 400",
        auth: false,
        request: {
          body: {
            user_id: "user_xyz456",
            events: [{ name: "page_view", params: {} }],
          },
        },
        expectedStatus: 400,
        expectedResponse: {
          code: 400,
          message: "Invalid request body",
        },
      },
      {
        name: "validation error — missing required events array returns 400",
        auth: false,
        request: {
          body: {
            client_id: "client_abc123",
            user_id: "user_xyz456",
          },
        },
        expectedStatus: 400,
        expectedResponse: {
          code: 400,
          message: "Invalid request body",
        },
      },
      {
        name: "validation error — events array is empty returns 400",
        auth: false,
        request: {
          body: {
            client_id: "client_abc123",
            events: [],
          },
        },
        expectedStatus: 400,
        expectedResponse: {
          code: 400,
          message: "Invalid request body",
        },
      },
    ],
  },
]
