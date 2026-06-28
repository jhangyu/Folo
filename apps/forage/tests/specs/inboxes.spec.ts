import type { ApiEndpointSpec } from "./auth.spec"

/**
 * API specs for inbox endpoints.
 * Source: docs/logs/2026-06-24/backend-api-requirements.md Section 11
 * Route: /inboxes (apps/forage/src/routes/inboxes.ts)
 *
 * Auth model:
 *  - CRUD endpoints (GET /inboxes, GET /inboxes/list, POST, PUT, DELETE) — session cookie required
 *  - Ingestion endpoints (POST /inboxes/email, POST /inboxes/webhook) — x-inbox-secret header required
 */
export const inboxesSpecs: ApiEndpointSpec[] = [
  // -----------------------------------------------------------------------
  // GET /inboxes — get inbox by handle (auth required)
  // -----------------------------------------------------------------------
  {
    method: "GET",
    path: "/inboxes",
    description: "Get a single inbox by handle for the authenticated user",
    cases: [
      {
        name: "happy path — returns InboxSchema for valid handle",
        request: {
          query: { handle: "my-inbox" },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: {
            id: "inbox_abc123",
            handle: "my-inbox",
            title: "My Inbox",
            userId: "user_xyz",
            secret: "s3cr3t",
          },
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          query: { handle: "my-inbox" },
        },
        expectedStatus: 401,
        expectedResponse: { code: 401 },
      },
      {
        name: "validation error — missing handle query param returns 400",
        request: {
          query: {},
        },
        expectedStatus: 400,
        expectedResponse: {
          code: 400,
          message: "handle is required",
        },
      },
    ],
  },

  // -----------------------------------------------------------------------
  // GET /inboxes/list — list all inboxes (auth required)
  // -----------------------------------------------------------------------
  {
    method: "GET",
    path: "/inboxes/list",
    description: "List all inboxes owned by the authenticated user",
    cases: [
      {
        name: "happy path — returns array of InboxSchema for current user",
        request: {},
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: [
            {
              id: "inbox_abc123",
              handle: "my-inbox",
              title: "My Inbox",
              userId: "user_xyz",
              secret: "s3cr3t",
            },
          ],
        },
      },
      {
        name: "happy path — returns empty array when user has no inboxes",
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

  // -----------------------------------------------------------------------
  // POST /inboxes — create inbox (auth required)
  // -----------------------------------------------------------------------
  {
    method: "POST",
    path: "/inboxes",
    description: "Create a new inbox for the authenticated user",
    cases: [
      {
        name: "happy path — creates inbox with handle and optional title",
        request: {
          body: { handle: "new-inbox", title: "New Inbox" },
        },
        expectedStatus: 200,
        expectedResponse: { code: 0, data: {} },
      },
      {
        name: "happy path — creates inbox with handle only (title optional)",
        request: {
          body: { handle: "minimal-inbox" },
        },
        expectedStatus: 200,
        expectedResponse: { code: 0, data: {} },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          body: { handle: "new-inbox" },
        },
        expectedStatus: 401,
        expectedResponse: { code: 401 },
      },
      {
        name: "validation error — missing handle in body returns 400",
        request: {
          body: {},
        },
        expectedStatus: 400,
        expectedResponse: {
          code: 400,
          message: "handle is required",
        },
      },
    ],
  },

  // -----------------------------------------------------------------------
  // PUT /inboxes — update inbox (auth required)
  // -----------------------------------------------------------------------
  {
    method: "PUT",
    path: "/inboxes",
    description: "Update the title of an existing inbox",
    cases: [
      {
        name: "happy path — updates inbox title and returns EmptyResponse",
        request: {
          body: { handle: "my-inbox", title: "Updated Title" },
        },
        expectedStatus: 200,
        expectedResponse: { code: 0, data: {} },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          body: { handle: "my-inbox", title: "Updated Title" },
        },
        expectedStatus: 401,
        expectedResponse: { code: 401 },
      },
      {
        name: "validation error — missing handle in body returns 400",
        request: {
          body: { title: "No Handle" },
        },
        expectedStatus: 400,
        expectedResponse: {
          code: 400,
          message: "handle and title are required",
        },
      },
      {
        name: "validation error — missing title in body returns 400",
        request: {
          body: { handle: "my-inbox" },
        },
        expectedStatus: 400,
        expectedResponse: {
          code: 400,
          message: "handle and title are required",
        },
      },
    ],
  },

  // -----------------------------------------------------------------------
  // DELETE /inboxes — delete inbox (auth required)
  // -----------------------------------------------------------------------
  {
    method: "DELETE",
    path: "/inboxes",
    description: "Delete an inbox by handle",
    cases: [
      {
        name: "happy path — deletes inbox and returns EmptyResponse",
        request: {
          body: { handle: "my-inbox" },
        },
        expectedStatus: 200,
        expectedResponse: { code: 0, data: {} },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          body: { handle: "my-inbox" },
        },
        expectedStatus: 401,
        expectedResponse: { code: 401 },
      },
      {
        name: "validation error — missing handle in body returns 400",
        request: {
          body: {},
        },
        expectedStatus: 400,
        expectedResponse: {
          code: 400,
          message: "handle is required",
        },
      },
    ],
  },

  // -----------------------------------------------------------------------
  // POST /inboxes/email — receive email for inbox (x-inbox-secret required)
  // -----------------------------------------------------------------------
  {
    method: "POST",
    path: "/inboxes/email",
    description:
      "Receive an inbound email and create an inbox entry (webhook-style, no session auth)",
    cases: [
      {
        name: "happy path — creates inbox entry from email payload",
        request: {
          headers: { "x-inbox-secret": "s3cr3t" },
          body: {
            from: { name: "Alice", address: "alice@example.com" },
            to: { address: "my-inbox@folo.is" },
            subject: "Hello from Alice",
            messageId: "<msgid@example.com>",
            date: "2026-06-24T10:00:00.000Z",
            html: "<p>Hello!</p>",
          },
        },
        expectedStatus: 200,
        expectedResponse: { code: 0, data: {} },
      },
      {
        name: "happy path — minimal required fields only (from and subject optional)",
        request: {
          headers: { "x-inbox-secret": "s3cr3t" },
          body: {
            to: { address: "my-inbox@folo.is" },
            messageId: "<msgid@example.com>",
            date: "2026-06-24T10:00:00.000Z",
          },
        },
        expectedStatus: 200,
        expectedResponse: { code: 0, data: {} },
      },
      {
        name: "auth failure — missing x-inbox-secret header returns 401",
        request: {
          body: {
            to: { address: "my-inbox@folo.is" },
            messageId: "<msgid@example.com>",
            date: "2026-06-24T10:00:00.000Z",
          },
        },
        expectedStatus: 401,
        expectedResponse: {
          code: 401,
          message: "Missing inbox secret",
        },
      },
      {
        name: "validation error — missing messageId in body returns 400",
        request: {
          headers: { "x-inbox-secret": "s3cr3t" },
          body: {
            to: { address: "my-inbox@folo.is" },
            date: "2026-06-24T10:00:00.000Z",
          },
        },
        expectedStatus: 400,
        expectedResponse: {
          code: 400,
          message: "messageId, date and to.address are required",
        },
      },
      {
        name: "validation error — missing date in body returns 400",
        request: {
          headers: { "x-inbox-secret": "s3cr3t" },
          body: {
            to: { address: "my-inbox@folo.is" },
            messageId: "<msgid@example.com>",
          },
        },
        expectedStatus: 400,
        expectedResponse: {
          code: 400,
          message: "messageId, date and to.address are required",
        },
      },
      {
        name: "validation error — missing to.address in body returns 400",
        request: {
          headers: { "x-inbox-secret": "s3cr3t" },
          body: {
            messageId: "<msgid@example.com>",
            date: "2026-06-24T10:00:00.000Z",
          },
        },
        expectedStatus: 400,
        expectedResponse: {
          code: 400,
          message: "messageId, date and to.address are required",
        },
      },
    ],
  },

  // -----------------------------------------------------------------------
  // POST /inboxes/webhook — webhook to create inbox entry (x-inbox-secret required)
  // -----------------------------------------------------------------------
  {
    method: "POST",
    path: "/inboxes/webhook",
    description: "Receive a webhook payload and create an inbox entry (no session auth)",
    cases: [
      {
        name: "happy path — creates inbox entry from full webhook payload",
        request: {
          headers: { "x-inbox-secret": "s3cr3t" },
          body: {
            guid: "entry-guid-001",
            publishedAt: "2026-06-24T10:00:00.000Z",
            title: "Webhook Entry Title",
            content: "<p>Entry content</p>",
            author: "Bob",
            url: "https://example.com/post/1",
            media: null,
            attachments: null,
          },
        },
        expectedStatus: 200,
        expectedResponse: { code: 0, data: {} },
      },
      {
        name: "happy path — minimal required fields only (guid + publishedAt)",
        request: {
          headers: { "x-inbox-secret": "s3cr3t" },
          body: {
            guid: "entry-guid-002",
            publishedAt: "2026-06-24T10:00:00.000Z",
          },
        },
        expectedStatus: 200,
        expectedResponse: { code: 0, data: {} },
      },
      {
        name: "auth failure — missing x-inbox-secret header returns 401",
        request: {
          body: {
            guid: "entry-guid-001",
            publishedAt: "2026-06-24T10:00:00.000Z",
          },
        },
        expectedStatus: 401,
        expectedResponse: {
          code: 401,
          message: "Missing inbox secret",
        },
      },
      {
        name: "validation error — missing guid in body returns 400",
        request: {
          headers: { "x-inbox-secret": "s3cr3t" },
          body: {
            publishedAt: "2026-06-24T10:00:00.000Z",
          },
        },
        expectedStatus: 400,
        expectedResponse: {
          code: 400,
          message: "guid and publishedAt are required",
        },
      },
      {
        name: "validation error — missing publishedAt in body returns 400",
        request: {
          headers: { "x-inbox-secret": "s3cr3t" },
          body: {
            guid: "entry-guid-001",
          },
        },
        expectedStatus: 400,
        expectedResponse: {
          code: 400,
          message: "guid and publishedAt are required",
        },
      },
    ],
  },
]
