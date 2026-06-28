import type { ApiEndpointSpec } from "./auth.spec"

/**
 * API specs for feed management endpoints.
 * Source: docs/logs/2026-06-24/backend-api-requirements.md Section 4
 * Route: /feeds (apps/forage/src/routes/feeds.ts)
 */
export const feedsSpecs: ApiEndpointSpec[] = [
  // -----------------------------------------------------------------------
  // GET /feeds — get feed by ID or URL
  // -----------------------------------------------------------------------
  {
    method: "GET",
    path: "/feeds",
    description: "Get feed by ID or URL",
    cases: [
      {
        name: "happy path — returns feed and analytics when queried by id",
        request: {
          query: { id: "feed_abc123" },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: {
            feed: {
              id: "feed_abc123",
              title: "Example Feed",
              url: "https://example.com/feed.xml",
              siteUrl: "https://example.com",
              description: "An example RSS feed",
              image: null,
              ownerUserId: null,
              errorAt: null,
              errorMessage: null,
            },
            analytics: {
              updatesPerWeek: 7,
              subscriptionCount: 42,
              latestEntryPublishedAt: "2026-06-24T00:00:00.000Z",
            },
          },
        },
      },
      {
        name: "happy path — returns feed and analytics when queried by url",
        request: {
          query: { url: "https://example.com/feed.xml" },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: {
            feed: {
              id: "feed_abc123",
              title: "Example Feed",
              url: "https://example.com/feed.xml",
            },
            analytics: {
              updatesPerWeek: 7,
              subscriptionCount: 42,
              latestEntryPublishedAt: "2026-06-24T00:00:00.000Z",
            },
          },
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          query: { id: "feed_abc123" },
        },
        expectedStatus: 401,
        expectedResponse: { code: 401 },
      },
      {
        name: "validation error — missing both id and url returns 400",
        request: {
          query: {},
        },
        expectedStatus: 400,
        expectedResponse: {
          code: 400,
          message: "Either id or url is required",
        },
      },
    ],
  },

  // -----------------------------------------------------------------------
  // GET /feeds/analytics — get analytics for multiple feeds
  // -----------------------------------------------------------------------
  {
    method: "GET",
    path: "/feeds/analytics",
    description: "Get analytics for multiple feeds by their IDs",
    cases: [
      {
        name: "happy path — returns analytics map for given feed ids",
        request: {
          query: { id: ["feed_abc123", "feed_def456"] },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: {
            feed_abc123: {
              subscriptionCount: 42,
              updatesPerWeek: 7,
              latestEntryPublishedAt: "2026-06-24T00:00:00.000Z",
            },
            feed_def456: {
              subscriptionCount: 15,
              updatesPerWeek: 3,
              latestEntryPublishedAt: "2026-06-20T12:00:00.000Z",
            },
          },
        },
      },
      {
        name: "happy path — single id as string (not array) is coerced to array",
        request: {
          query: { id: "feed_abc123" },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: {
            feed_abc123: {
              subscriptionCount: 42,
              updatesPerWeek: 7,
              latestEntryPublishedAt: "2026-06-24T00:00:00.000Z",
            },
          },
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          query: { id: "feed_abc123" },
        },
        expectedStatus: 401,
        expectedResponse: { code: 401 },
      },
      {
        name: "validation error — missing id query parameter returns 400",
        request: {
          query: {},
        },
        expectedStatus: 400,
        expectedResponse: {
          code: 400,
          message: "id is required",
        },
      },
    ],
  },

  // -----------------------------------------------------------------------
  // POST /feeds/refresh — trigger feed re-crawl
  // -----------------------------------------------------------------------
  {
    method: "POST",
    path: "/feeds/refresh",
    description: "Trigger a feed re-crawl by ID",
    cases: [
      {
        name: "happy path — enqueues refresh job and returns confirmation",
        request: {
          body: { id: "feed_abc123" },
        },
        expectedStatus: 200,
        expectedResponse: { code: 0, data: null },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          body: { id: "feed_abc123" },
        },
        expectedStatus: 401,
        expectedResponse: { code: 401 },
      },
      {
        name: "validation error — missing id in body returns 400",
        request: {
          body: {},
        },
        expectedStatus: 400,
        expectedResponse: {
          code: 400,
          message: "id is required",
        },
      },
    ],
  },

  // -----------------------------------------------------------------------
  // POST /feeds/reset — reset feed (clear entries)
  // -----------------------------------------------------------------------
  {
    method: "POST",
    path: "/feeds/reset",
    description: "Reset a feed by clearing its entries",
    cases: [
      {
        name: "happy path — clears feed entries and returns confirmation",
        request: {
          body: { id: "feed_abc123" },
        },
        expectedStatus: 200,
        expectedResponse: { code: 0, data: null },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          body: { id: "feed_abc123" },
        },
        expectedStatus: 401,
        expectedResponse: { code: 401 },
      },
      {
        name: "validation error — missing id in body returns 400",
        request: {
          body: {},
        },
        expectedStatus: 400,
        expectedResponse: {
          code: 400,
          message: "id is required",
        },
      },
    ],
  },

  // -----------------------------------------------------------------------
  // GET /feeds/claim/message — get ownership verification message
  // -----------------------------------------------------------------------
  {
    method: "GET",
    path: "/feeds/claim/message",
    description: "Get the ownership verification challenge message for a feed",
    cases: [
      {
        name: "happy path — returns json and xml challenge strings for feedId",
        request: {
          query: { feedId: "feed_abc123" },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: {
            json: '{"follow_challenge":{"userId":"","feedId":"feed_abc123"}}',
            xml: "<follow_challenge><userId></userId><feedId>feed_abc123</feedId></follow_challenge>",
          },
        },
      },
      {
        name: "happy path — XML-encodes special characters in feedId",
        request: {
          query: { feedId: "feed_<special>&'\"" },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: {
            json: '{"follow_challenge":{"userId":"","feedId":"feed_<special>&\'"}}',
            xml: "<follow_challenge><userId></userId><feedId>feed_&lt;special&gt;&amp;&apos;&quot;</feedId></follow_challenge>",
          },
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          query: { feedId: "feed_abc123" },
        },
        expectedStatus: 401,
        expectedResponse: { code: 401 },
      },
      {
        name: "validation error — missing feedId returns 400",
        request: {
          query: {},
        },
        expectedStatus: 400,
        expectedResponse: {
          code: 400,
          message: "feedId is required",
        },
      },
    ],
  },

  // -----------------------------------------------------------------------
  // POST /feeds/claim/challenge — submit ownership claim challenge
  // -----------------------------------------------------------------------
  {
    method: "POST",
    path: "/feeds/claim/challenge",
    description: "Submit an ownership claim challenge to claim a feed",
    cases: [
      {
        name: "happy path — verifies challenge and returns confirmation",
        request: {
          body: { feedId: "feed_abc123" },
        },
        expectedStatus: 200,
        expectedResponse: { code: 0, data: null },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          body: { feedId: "feed_abc123" },
        },
        expectedStatus: 401,
        expectedResponse: { code: 401 },
      },
      {
        name: "validation error — missing feedId in body returns 400",
        request: {
          body: {},
        },
        expectedStatus: 400,
        expectedResponse: {
          code: 400,
          message: "feedId is required",
        },
      },
    ],
  },

  // -----------------------------------------------------------------------
  // GET /feeds/claim/list — list claimed feeds
  // -----------------------------------------------------------------------
  {
    method: "GET",
    path: "/feeds/claim/list",
    description: "List all feeds claimed by the authenticated user",
    cases: [
      {
        name: "happy path — returns array of claimed feeds with tipAmount",
        request: {},
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: [
            {
              id: "feed_abc123",
              title: "My Claimed Feed",
              url: "https://example.com/feed.xml",
              tipAmount: 100,
            },
          ],
        },
      },
      {
        name: "happy path — returns empty array when user has no claimed feeds",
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
]
