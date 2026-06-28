import type { ApiEndpointSpec } from "./auth.spec"

/**
 * API specs for /subscriptions endpoints
 * Reference: docs/logs/2026-06-24/backend-api-requirements.md Section 5
 * Source route: apps/forage/src/routes/subscriptions.ts
 */
export const subscriptionsSpecs: ApiEndpointSpec[] = [
  // ──────────────────────────────────────────────
  // GET /subscriptions
  // ──────────────────────────────────────────────
  {
    method: "GET",
    path: "/subscriptions",
    description: "List subscriptions (filtered by view/userId)",
    cases: [
      {
        name: "happy path — returns subscription list",
        auth: true,
        request: {
          query: { view: "0" },
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: [
            {
              userId: "",
              feedId: "",
              view: 0,
              category: null,
              title: null,
              createdAt: "",
              isPrivate: false,
              hideFromTimeline: null,
              feeds: {
                type: "feed",
                id: "",
                url: "",
                title: "",
                description: null,
                siteUrl: null,
                image: null,
                errorMessage: null,
                errorAt: null,
                ownerUserId: null,
                owner: null, // null when ownerUserId is null; user profile { id, name, handle, image, bio, website, socialLinks } when set
              },
            },
          ],
        },
      },
      {
        name: "auth failure — no session token",
        auth: false,
        request: {},
        expectedStatus: 401,
      },
      {
        name: "validation error — view out of range",
        auth: true,
        request: {
          query: { view: "99" },
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "Invalid query parameters",
        },
      },
    ],
  },

  // ──────────────────────────────────────────────
  // POST /subscriptions
  // ──────────────────────────────────────────────
  {
    method: "POST",
    path: "/subscriptions",
    description: "Subscribe to a feed or list",
    cases: [
      {
        name: "happy path — subscribe by feedId",
        auth: true,
        request: {
          body: {
            feedId: "feed_abc123",
            view: 0,
            isPrivate: false,
          },
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          feed: {
            type: "feed",
            id: "",
            url: "",
            title: "",
            description: null,
            siteUrl: null,
            image: null,
            errorMessage: null,
            errorAt: null,
            ownerUserId: null,
          },
          list: null,
          // unread: { [feedId]: 0 } — key is the subscribed feedId, value is always 0 for new subscription
          unread: { feed_abc123: 0 },
        },
      },
      {
        name: "happy path — subscribe by URL with category",
        auth: true,
        request: {
          body: {
            url: "https://example.com/feed.xml",
            view: 1,
            isPrivate: true,
            category: "Tech",
            title: "Example Feed",
          },
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          feed: {
            type: "feed",
            id: "",
            url: "",
            title: "",
            description: null,
            siteUrl: null,
            image: null,
            errorMessage: null,
            errorAt: null,
            ownerUserId: null,
          },
          list: null,
          // unread: { [resolvedFeedId]: 0 } — key is dynamically resolved after URL lookup/creation
          unread: { "": 0 },
        },
      },
      {
        name: "auth failure — no session token",
        auth: false,
        request: {
          body: {
            feedId: "feed_abc123",
            view: 0,
            isPrivate: false,
          },
        },
        expectedStatus: 401,
      },
      {
        name: "validation error — missing required field `view`",
        auth: true,
        request: {
          body: {
            feedId: "feed_abc123",
            isPrivate: false,
            // view is required but omitted
          },
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "Invalid request body",
        },
      },
      {
        name: "validation error — missing required field `isPrivate`",
        auth: true,
        request: {
          body: {
            feedId: "feed_abc123",
            view: 0,
            // isPrivate is required but omitted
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
  // PATCH /subscriptions
  // ──────────────────────────────────────────────
  {
    method: "PATCH",
    path: "/subscriptions",
    description: "Update subscription settings",
    cases: [
      {
        name: "happy path — update category and view",
        auth: true,
        request: {
          body: {
            feedId: "feed_abc123",
            view: 2,
            category: "Science",
          },
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: null,
        },
      },
      {
        name: "happy path — update list subscription title",
        auth: true,
        request: {
          body: {
            listId: "list_xyz789",
            title: "My Custom Title",
            isPrivate: true,
          },
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: null,
        },
      },
      {
        name: "auth failure — no session token",
        auth: false,
        request: {
          body: {
            feedId: "feed_abc123",
            view: 2,
          },
        },
        expectedStatus: 401,
      },
      {
        name: "validation error — view out of valid range",
        auth: true,
        request: {
          body: {
            feedId: "feed_abc123",
            view: 6, // valid range is 0-5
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
  // DELETE /subscriptions
  // ──────────────────────────────────────────────
  {
    method: "DELETE",
    path: "/subscriptions",
    description: "Unsubscribe from feed(s) or list",
    cases: [
      {
        name: "happy path — unsubscribe from single feed",
        auth: true,
        request: {
          body: {
            feedIdList: ["feed_abc123"],
          },
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: null,
        },
      },
      {
        name: "happy path — unsubscribe from list",
        auth: true,
        request: {
          body: {
            listId: "list_xyz789",
          },
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: null,
        },
      },
      {
        name: "auth failure — no session token",
        auth: false,
        request: {
          body: {
            feedIdList: ["feed_abc123"],
          },
        },
        expectedStatus: 401,
      },
      {
        name: "validation error — feedIdList must be array of strings",
        auth: true,
        request: {
          body: {
            feedIdList: [123, 456], // should be strings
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
  // PATCH /subscriptions/batch
  // ──────────────────────────────────────────────
  {
    method: "PATCH",
    path: "/subscriptions/batch",
    description: "Batch update multiple subscriptions",
    cases: [
      {
        name: "happy path — batch update category and view",
        auth: true,
        request: {
          body: {
            feedIds: ["feed_1", "feed_2", "feed_3"],
            category: "Technology",
            view: 0,
          },
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: null,
        },
      },
      {
        name: "happy path — batch update with null category (clear category)",
        auth: true,
        request: {
          body: {
            feedIds: ["feed_1", "feed_2"],
            category: null,
            view: 1,
          },
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: null,
        },
      },
      {
        name: "auth failure — no session token",
        auth: false,
        request: {
          body: {
            feedIds: ["feed_1"],
            view: 0,
          },
        },
        expectedStatus: 401,
      },
      {
        name: "validation error — feedIds exceeds max of 500",
        auth: true,
        request: {
          body: {
            feedIds: Array.from({ length: 501 }, (_, i) => `feed_${i}`),
            view: 0,
          },
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "Invalid request body",
        },
      },
      {
        name: "validation error — missing required field `view`",
        auth: true,
        request: {
          body: {
            feedIds: ["feed_1"],
            // view is required but omitted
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
  // POST /subscriptions/parse-opml
  // ──────────────────────────────────────────────
  {
    method: "POST",
    path: "/subscriptions/parse-opml",
    description: "Parse OPML file (raw ArrayBuffer) and return parsed subscriptions",
    cases: [
      {
        name: "happy path — valid OPML ArrayBuffer parsed successfully",
        auth: true,
        request: {
          headers: { "Content-Type": "application/octet-stream" },
          body: "<opml>...</opml>", // represents raw ArrayBuffer OPML content
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: {
            subscriptions: [],
            remaining: 0,
          },
        },
      },
      {
        name: "auth failure — no session token",
        auth: false,
        request: {
          headers: { "Content-Type": "application/octet-stream" },
          body: "<opml>...</opml>",
        },
        expectedStatus: 401,
      },
      {
        name: "validation error — empty body",
        auth: true,
        request: {
          headers: { "Content-Type": "application/octet-stream" },
          body: null,
        },
        expectedStatus: 400,
      },
    ],
  },

  // ──────────────────────────────────────────────
  // POST /subscriptions/import
  // ──────────────────────────────────────────────
  {
    method: "POST",
    path: "/subscriptions/import",
    description: "Import subscriptions from OPML (FormData with file + selected items)",
    cases: [
      {
        name: "happy path — import selected OPML items",
        auth: true,
        request: {
          headers: { "Content-Type": "multipart/form-data" },
          body: {
            file: "<OPML Blob>",
            items: JSON.stringify(["https://example.com/feed.xml"]),
          },
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: {
            successfulItems: [],
            conflictItems: [],
            parsedErrorItems: [],
          },
        },
      },
      {
        name: "auth failure — no session token",
        auth: false,
        request: {
          headers: { "Content-Type": "multipart/form-data" },
          body: {
            file: "<OPML Blob>",
            items: JSON.stringify([]),
          },
        },
        expectedStatus: 401,
      },
      {
        name: "validation error — missing `file` field in FormData",
        auth: true,
        request: {
          headers: { "Content-Type": "multipart/form-data" },
          body: {
            // file is missing
            items: JSON.stringify(["https://example.com/feed.xml"]),
          },
        },
        expectedStatus: 400,
      },
    ],
  },

  // ──────────────────────────────────────────────
  // GET /subscriptions/export
  // ──────────────────────────────────────────────
  {
    method: "GET",
    path: "/subscriptions/export",
    description: "Export subscriptions as OPML file",
    cases: [
      {
        name: "happy path — export with format=opml",
        auth: true,
        request: {
          query: { format: "opml" },
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: {
            // content is an XML string starting with the OPML declaration
            filename: "subscriptions.opml",
            contentType: "text/xml",
          },
        },
      },
      {
        name: "auth failure — no session token",
        auth: false,
        request: {
          query: { format: "opml" },
        },
        expectedStatus: 401,
      },
      {
        name: "validation error — missing format param",
        auth: true,
        request: {
          query: {},
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "format=opml is required",
        },
      },
      {
        name: "validation error — unsupported format value",
        auth: true,
        request: {
          query: { format: "json" },
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "format=opml is required",
        },
      },
    ],
  },
]
