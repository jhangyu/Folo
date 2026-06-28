import type { ApiEndpointSpec } from "./auth.spec"

/**
 * API specs for trending endpoints.
 * Source: docs/logs/2026-06-24/backend-api-requirements.md Section 12
 * Route: /trending (apps/forage/src/routes/trending.ts)
 *
 * Auth model: ALL trending endpoints are PUBLIC — no session cookie required.
 */
export const trendingSpecs: ApiEndpointSpec[] = [
  // -----------------------------------------------------------------------
  // GET /trending/feeds — get trending feeds
  // -----------------------------------------------------------------------
  {
    method: "GET",
    path: "/trending/feeds",
    description: "Get trending feeds (public endpoint, cached 5 min)",
    cases: [
      {
        name: "happy path — returns trending feeds with default params",
        request: {
          query: {},
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: [
            {
              feed: {
                id: "feed_trend001",
                title: "Hacker News",
                url: "https://news.ycombinator.com/rss",
                siteUrl: "https://news.ycombinator.com",
                description: "Hacker News RSS",
                image: null,
                ownerUserId: null,
                errorAt: null,
                errorMessage: null,
              },
            },
          ],
        },
      },
      {
        name: "happy path — returns trending feeds filtered by range 1d",
        request: {
          query: { range: "1d" },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: [
            {
              feed: {
                id: "feed_trend001",
                title: "Hacker News",
                url: "https://news.ycombinator.com/rss",
              },
            },
          ],
        },
      },
      {
        name: "happy path — returns trending feeds filtered by range 3d",
        request: {
          query: { range: "3d" },
        },
        expectedStatus: 200,
        expectedResponse: { code: 0, data: [] },
      },
      {
        name: "happy path — returns trending feeds filtered by range 7d",
        request: {
          query: { range: "7d" },
        },
        expectedStatus: 200,
        expectedResponse: { code: 0, data: [] },
      },
      {
        name: "happy path — returns trending feeds filtered by range 30d",
        request: {
          query: { range: "30d" },
        },
        expectedStatus: 200,
        expectedResponse: { code: 0, data: [] },
      },
      {
        name: "happy path — returns trending feeds filtered by view type",
        request: {
          query: { view: "0" },
        },
        expectedStatus: 200,
        expectedResponse: { code: 0, data: [] },
      },
      {
        name: "happy path — returns trending feeds filtered by English language",
        request: {
          query: { language: "eng" },
        },
        expectedStatus: 200,
        expectedResponse: { code: 0, data: [] },
      },
      {
        name: "happy path — returns trending feeds filtered by Chinese language",
        request: {
          query: { language: "cmn" },
        },
        expectedStatus: 200,
        expectedResponse: { code: 0, data: [] },
      },
      {
        name: "happy path — uses custom limit to restrict result count",
        request: {
          query: { limit: "5" },
        },
        expectedStatus: 200,
        expectedResponse: { code: 0, data: [] },
      },
      {
        name: "happy path — combines range, view, language and limit filters",
        request: {
          query: { range: "7d", view: "1", language: "eng", limit: "10" },
        },
        expectedStatus: 200,
        expectedResponse: { code: 0, data: [] },
      },
      {
        name: "validation error — invalid range value returns 400",
        request: {
          query: { range: "2d" },
        },
        expectedStatus: 400,
        expectedResponse: { code: 400, message: "Invalid query parameters" },
      },
      {
        name: "validation error — invalid language value returns 400",
        request: {
          query: { language: "fra" },
        },
        expectedStatus: 400,
        expectedResponse: { code: 400, message: "Invalid query parameters" },
      },
      {
        name: "validation error — view out of range (>5) returns 400",
        request: {
          query: { view: "6" },
        },
        expectedStatus: 400,
        expectedResponse: { code: 400, message: "Invalid query parameters" },
      },
      {
        name: "validation error — limit exceeding max (100) returns 400",
        request: {
          query: { limit: "101" },
        },
        expectedStatus: 400,
        expectedResponse: { code: 400, message: "Invalid query parameters" },
      },
      {
        name: "validation error — non-numeric limit returns 400",
        request: {
          query: { limit: "all" },
        },
        expectedStatus: 400,
        expectedResponse: { code: 400, message: "Invalid query parameters" },
      },
    ],
  },
]
