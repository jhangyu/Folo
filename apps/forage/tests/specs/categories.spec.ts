import type { ApiEndpointSpec } from "./auth.spec"

/**
 * API specs for /categories endpoints
 * Reference: docs/logs/2026-06-24/backend-api-requirements.md Section 6
 * Source route: apps/forage/src/routes/categories.ts
 */
export const categoriesSpecs: ApiEndpointSpec[] = [
  // ──────────────────────────────────────────────
  // PATCH /categories — rename/update category
  // ──────────────────────────────────────────────
  {
    method: "PATCH",
    path: "/categories",
    description: "Rename or reassign a category for a list of feed subscriptions",
    cases: [
      {
        name: "happy path — renames category for given feedIdList",
        auth: true,
        request: {
          body: {
            feedIdList: ["feed_abc123", "feed_def456"],
            category: "Tech",
          },
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: null,
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          body: {
            feedIdList: ["feed_abc123"],
            category: "Tech",
          },
        },
        expectedStatus: 401,
      },
      {
        name: "validation error — missing category field returns 400",
        auth: true,
        request: {
          body: {
            feedIdList: ["feed_abc123"],
          },
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "feedIdList and category are required",
        },
      },
      {
        name: "validation error — missing feedIdList field returns 400",
        auth: true,
        request: {
          body: {
            category: "Tech",
          },
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "feedIdList and category are required",
        },
      },
      {
        name: "validation error — empty body returns 400",
        auth: true,
        request: {
          body: {},
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "feedIdList and category are required",
        },
      },
    ],
  },

  // ──────────────────────────────────────────────
  // DELETE /categories — delete category
  // ──────────────────────────────────────────────
  {
    method: "DELETE",
    path: "/categories",
    description: "Delete a category and optionally remove its feed subscriptions",
    cases: [
      {
        name: "happy path — deletes category without removing subscriptions",
        auth: true,
        request: {
          body: {
            feedIdList: ["feed_abc123", "feed_def456"],
            deleteSubscriptions: false,
          },
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: null,
        },
      },
      {
        name: "happy path — deletes category and removes subscriptions",
        auth: true,
        request: {
          body: {
            feedIdList: ["feed_abc123"],
            deleteSubscriptions: true,
          },
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: null,
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          body: {
            feedIdList: ["feed_abc123"],
            deleteSubscriptions: false,
          },
        },
        expectedStatus: 401,
      },
      {
        name: "validation error — missing deleteSubscriptions field returns 400",
        auth: true,
        request: {
          body: {
            feedIdList: ["feed_abc123"],
          },
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "feedIdList and deleteSubscriptions are required",
        },
      },
      {
        name: "validation error — missing feedIdList field returns 400",
        auth: true,
        request: {
          body: {
            deleteSubscriptions: true,
          },
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "feedIdList and deleteSubscriptions are required",
        },
      },
    ],
  },
]
