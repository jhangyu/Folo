import type { ApiEndpointSpec } from "./auth.spec"

/**
 * API specs for RSSHub Instance Management endpoints.
 * Source: docs/logs/2026-06-24/backend-api-requirements.md Section 13
 * Route: /rsshub (apps/forage/src/routes/rsshub.ts)
 *
 * All endpoints require session cookie authentication.
 *
 * Response envelope:
 *   success:  { code: 0, data: ... }
 *   error:    { code: 400, message: "..." }
 *   auth fail: { code: 401 }
 */

export const rsshubSpecs: ApiEndpointSpec[] = [
  // -------------------------------------------------------------------------
  // GET /rsshub/list — list RSSHub instances
  // -------------------------------------------------------------------------
  {
    method: "GET",
    path: "/rsshub/list",
    description: "List all RSSHub instances registered by the authenticated user",
    auth: true,
    cases: [
      {
        name: "happy path — returns array of instances with owner info",
        auth: true,
        request: {},
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: [
            {
              id: "rsshub_instance_01",
              baseUrl: "https://rsshub.app",
              accessKey: null,
              owner: {
                id: "<user-id>",
                name: "Test User",
              },
            },
          ],
        },
      },
      {
        name: "happy path — returns empty array when no instances registered",
        auth: true,
        request: {},
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: [],
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {},
        expectedStatus: 401,
        expectedResponse: { code: 401 },
      },
    ],
  },

  // -------------------------------------------------------------------------
  // GET /rsshub/:id — get RSSHub instance by ID
  // -------------------------------------------------------------------------
  {
    method: "GET",
    path: "/rsshub/:id",
    description: "Get details of a specific RSSHub instance by its ID",
    auth: true,
    cases: [
      {
        name: "happy path — returns instance with baseUrl and accessKey for valid id",
        auth: true,
        request: {
          params: { id: "rsshub_instance_01" },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: {
            instance: {
              id: "rsshub_instance_01",
              baseUrl: "https://rsshub.app",
              accessKey: null,
            },
          },
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          params: { id: "rsshub_instance_01" },
        },
        expectedStatus: 401,
        expectedResponse: { code: 401 },
      },
      {
        name: "not found — non-existent instance id returns 404",
        auth: true,
        request: {
          params: { id: "rsshub_nonexistent" },
        },
        expectedStatus: 404,
        expectedResponse: {
          code: 404,
          message: "Instance not found",
        },
      },
    ],
  },

  // -------------------------------------------------------------------------
  // POST /rsshub — add/register a new RSSHub instance
  // -------------------------------------------------------------------------
  {
    method: "POST",
    path: "/rsshub",
    description: "Register a new RSSHub instance with baseUrl and optional accessKey",
    auth: true,
    cases: [
      {
        name: "happy path — creates instance with baseUrl only",
        auth: true,
        request: {
          body: {
            baseUrl: "https://rsshub.app",
          },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: {
            id: "<instance-id>",
            baseUrl: "https://rsshub.app",
            accessKey: null,
          },
        },
      },
      {
        name: "happy path — creates instance with baseUrl and accessKey",
        auth: true,
        request: {
          body: {
            baseUrl: "https://self-hosted.rsshub.example.com",
            accessKey: "my_secret_key",
          },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: {
            baseUrl: "https://self-hosted.rsshub.example.com",
          },
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          body: { baseUrl: "https://rsshub.app" },
        },
        expectedStatus: 401,
        expectedResponse: { code: 401 },
      },
      {
        name: "validation error — missing required baseUrl returns 400",
        auth: true,
        request: {
          body: {
            accessKey: "my_secret_key",
          },
        },
        expectedStatus: 400,
        expectedResponse: {
          code: 400,
          message: "baseUrl is required",
        },
      },
      {
        name: "validation error — invalid baseUrl format returns 400",
        auth: true,
        request: {
          body: {
            baseUrl: "not-a-valid-url",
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

  // -------------------------------------------------------------------------
  // POST /rsshub/use — set the active RSSHub instance
  // -------------------------------------------------------------------------
  {
    method: "POST",
    path: "/rsshub/use",
    description: "Set the active RSSHub instance for the authenticated user",
    auth: true,
    cases: [
      {
        name: "happy path — sets specified instance as active",
        auth: true,
        request: {
          body: {
            id: "rsshub_instance_01",
          },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: null,
        },
      },
      {
        name: "happy path — passing null id resets to default public instance",
        auth: true,
        request: {
          body: {
            id: null,
          },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: null,
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          body: { id: "rsshub_instance_01" },
        },
        expectedStatus: 401,
        expectedResponse: { code: 401 },
      },
      {
        name: "validation error — missing id field returns 400",
        auth: true,
        request: {
          body: {},
        },
        expectedStatus: 400,
        expectedResponse: {
          code: 400,
          message: "Invalid request body",
        },
      },
      {
        name: "not found — non-existent instance id returns 404",
        auth: true,
        request: {
          body: { id: "rsshub_nonexistent" },
        },
        expectedStatus: 404,
        expectedResponse: {
          code: 404,
          message: "Instance not found",
        },
      },
    ],
  },

  // -------------------------------------------------------------------------
  // DELETE /rsshub/:id — delete a RSSHub instance
  // -------------------------------------------------------------------------
  {
    method: "DELETE",
    path: "/rsshub/:id",
    description: "Delete a specific RSSHub instance by its ID",
    auth: true,
    cases: [
      {
        name: "happy path — successfully deletes existing instance",
        auth: true,
        request: {
          params: { id: "rsshub_instance_01" },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: null,
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          params: { id: "rsshub_instance_01" },
        },
        expectedStatus: 401,
        expectedResponse: { code: 401 },
      },
      {
        name: "not found — deleting a non-existent instance returns 404",
        auth: true,
        request: {
          params: { id: "rsshub_nonexistent" },
        },
        expectedStatus: 404,
        expectedResponse: {
          code: 404,
          message: "Instance not found",
        },
      },
    ],
  },

  // -------------------------------------------------------------------------
  // GET /rsshub/status — get RSSHub connection status
  // -------------------------------------------------------------------------
  {
    method: "GET",
    path: "/rsshub/status",
    description: "Get the connection status of the currently active RSSHub instance",
    auth: true,
    cases: [
      {
        name: "happy path — returns connected status for a reachable instance",
        auth: true,
        request: {},
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: {
            connected: true,
            url: "https://rsshub.app",
          },
        },
      },
      {
        name: "happy path — returns disconnected status when instance is unreachable",
        auth: true,
        request: {},
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: {
            connected: false,
          },
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {},
        expectedStatus: 401,
        expectedResponse: { code: 401 },
      },
    ],
  },
]
