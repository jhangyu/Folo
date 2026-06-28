import type { ApiEndpointSpec } from "./auth.spec"

/**
 * API specs for discovery endpoints.
 * Source: docs/logs/2026-06-24/backend-api-requirements.md Section 12
 * Route: /discover (apps/forage/src/routes/discover.ts)
 *
 * Auth model: ALL discovery endpoints are PUBLIC — no session cookie required.
 */
export const discoverSpecs: ApiEndpointSpec[] = [
  // -----------------------------------------------------------------------
  // POST /discover — search for feeds or lists
  // -----------------------------------------------------------------------
  {
    method: "POST",
    path: "/discover",
    description: "Search for feeds or lists by keyword (public endpoint)",
    cases: [
      {
        name: "happy path — returns DiscoveryItems when searching feeds by keyword",
        request: {
          body: { keyword: "typescript", target: "feeds" },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: [
            {
              feed: {
                id: "feed_ts001",
                title: "TypeScript Blog",
                url: "https://typescript.blog/feed.xml",
                siteUrl: "https://typescript.blog",
                description: "Latest from the TypeScript team",
                image: null,
                ownerUserId: null,
                errorAt: null,
                errorMessage: null,
              },
              list: null,
              subscriptionCount: 1200,
            },
          ],
        },
      },
      {
        name: "happy path — returns DiscoveryItems when searching lists by keyword",
        request: {
          body: { keyword: "react", target: "lists" },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: [
            {
              feed: null,
              list: {
                id: "list_react001",
                title: "React Ecosystem",
                description: "Best React feeds curated",
                view: 0,
                image: null,
                fee: 0,
                feedIds: ["feed_001", "feed_002"],
                ownerUserId: "user_xyz",
              },
              subscriptionCount: 350,
            },
          ],
        },
      },
      {
        name: "happy path — returns mixed results when no target specified",
        request: {
          body: { keyword: "javascript" },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: [
            {
              feed: {
                id: "feed_js001",
                title: "JavaScript Weekly",
                url: "https://javascriptweekly.com/rss",
              },
              list: null,
              subscriptionCount: 5000,
            },
            {
              feed: null,
              list: {
                id: "list_js001",
                title: "JS Resources",
              },
              subscriptionCount: 200,
            },
          ],
        },
      },
      {
        name: "happy path — returns empty array when no results match keyword",
        request: {
          body: { keyword: "zzznoresultsxxx" },
        },
        expectedStatus: 200,
        expectedResponse: { code: 0, data: [] },
      },
      {
        name: "validation error — missing keyword in body returns 400",
        request: {
          body: {},
        },
        expectedStatus: 400,
        expectedResponse: { code: 400, message: "keyword is required" },
      },
      {
        name: "validation error — invalid target value returns 400",
        request: {
          body: { keyword: "test", target: "invalid" },
        },
        expectedStatus: 400,
        expectedResponse: { code: 400, message: "invalid target" },
      },
    ],
  },

  // -----------------------------------------------------------------------
  // GET /discover/rsshub — browse RSSHub routes by category/namespace
  // -----------------------------------------------------------------------
  {
    method: "GET",
    path: "/discover/rsshub",
    description: "Browse RSSHub routes by category or namespace (public endpoint)",
    cases: [
      {
        name: "happy path — returns all namespaces when no filters provided",
        request: {
          query: {},
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: {
            github: { name: "GitHub" },
            twitter: { name: "Twitter" },
          },
        },
      },
      {
        name: "happy path — filters results by category",
        request: {
          query: { category: "social-media" },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: {
            twitter: { name: "Twitter" },
          },
        },
      },
      {
        name: "happy path — filters results by namespace",
        request: {
          query: { namespace: "twitter" },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: {
            twitter: { name: "Twitter", routes: {} },
          },
        },
      },
      {
        name: "happy path — filters results by lang",
        request: {
          query: { lang: "zh-CN" },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: {
            bilibili: { name: "bilibili" },
          },
        },
      },
      {
        name: "happy path — filters by multiple categories (comma-separated string)",
        request: {
          query: { categories: "social-media,tech-news" },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: {
            github: { name: "GitHub" },
          },
        },
      },
      {
        name: "happy path — filters by namespace and lang together",
        request: {
          query: { namespace: "github", lang: "en" },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: {
            github: { name: "GitHub", routes: {} },
          },
        },
      },
    ],
  },

  // -----------------------------------------------------------------------
  // GET /discover/rsshub/route — get specific RSSHub route details
  // -----------------------------------------------------------------------
  {
    method: "GET",
    path: "/discover/rsshub/route",
    description: "Get route definition details for a specific RSSHub route (public endpoint)",
    cases: [
      {
        name: "happy path — returns route definition for a valid RSSHub route",
        request: {
          query: { route: "/github/trending/daily/javascript" },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: {
            name: "Trending",
            path: "/github/trending/:since/:language",
          },
        },
      },
      {
        name: "happy path — returns route definition for a namespace root route",
        request: {
          query: { route: "/twitter/user/:id" },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: {
            name: "User Tweets",
            path: "/twitter/user/:id",
          },
        },
      },
      {
        name: "validation error — missing route query param returns 400",
        request: {
          query: {},
        },
        expectedStatus: 400,
        expectedResponse: { code: 400, message: "route is required" },
      },
      {
        name: "validation error — route exceeding 500 chars returns 400",
        request: {
          query: { route: "/".repeat(501) },
        },
        expectedStatus: 400,
        expectedResponse: { code: 400, message: "route too long" },
      },
    ],
  },

  // -----------------------------------------------------------------------
  // GET /discover/rsshub-analytics — get RSSHub popular/analytics data
  // -----------------------------------------------------------------------
  {
    method: "GET",
    path: "/discover/rsshub-analytics",
    description: "Get RSSHub popular routes and usage analytics (public endpoint)",
    cases: [
      {
        name: "happy path — returns analytics data with no params required",
        request: {
          query: {},
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: {
            topRoutes: [{ route: "/github/trending", subscriptionCount: 1000 }],
          },
        },
      },
    ],
  },
]
