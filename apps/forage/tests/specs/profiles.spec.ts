import type { ApiEndpointSpec } from "./auth.spec"

/**
 * API specs for user profile endpoints.
 * Source: docs/logs/2026-06-24/backend-api-requirements.md Section 2
 * Route: /profiles (apps/forage/src/routes/profiles.ts)
 */
export const profilesSpecs: ApiEndpointSpec[] = [
  // ──────────────────────────────────────────────
  // GET /profiles/:id
  // ──────────────────────────────────────────────
  {
    method: "GET",
    path: "/profiles/:id",
    description: "Get a user profile by ID (or handle via query param)",
    cases: [
      {
        name: "happy path — returns profile for valid user id",
        auth: true,
        request: {
          params: { id: "user_abc123" },
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: {
            id: "user_abc123",
            name: null,
            handle: null,
            image: null,
            bio: null,
            website: null,
            socialLinks: null,
          },
        },
      },
      {
        name: "happy path — returns profile queried by handle",
        auth: true,
        request: {
          params: { id: "user_abc123" },
          query: { handle: "john_doe" },
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: {
            id: "user_abc123",
            name: null,
            handle: null,
            image: null,
            bio: null,
            website: null,
            socialLinks: null,
          },
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          params: { id: "user_abc123" },
        },
        expectedStatus: 401,
      },
      {
        name: "not found — profile does not exist returns 404",
        auth: true,
        request: {
          params: { id: "user_nonexistent" },
        },
        expectedStatus: 404,
        expectedBody: {
          code: 404,
          message: "Profile not found",
        },
      },
    ],
  },

  // ──────────────────────────────────────────────
  // POST /profiles/batch
  // ──────────────────────────────────────────────
  {
    method: "POST",
    path: "/profiles/batch",
    description: "Batch-fetch multiple user profiles by ID",
    cases: [
      {
        name: "happy path — returns profiles map for given ids",
        auth: true,
        request: {
          body: {
            ids: ["user_abc123", "user_def456"],
          },
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: {
            user_abc123: {
              id: "user_abc123",
              name: null,
              handle: null,
              image: null,
              bio: null,
              website: null,
              socialLinks: null,
            },
            user_def456: {
              id: "user_def456",
              name: null,
              handle: null,
              image: null,
              bio: null,
              website: null,
              socialLinks: null,
            },
          },
        },
      },
      {
        name: "happy path — returns map with single id",
        auth: true,
        request: {
          body: {
            ids: ["user_abc123"],
          },
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: {
            user_abc123: {
              id: "user_abc123",
              name: null,
              handle: null,
              image: null,
              bio: null,
              website: null,
              socialLinks: null,
            },
          },
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          body: {
            ids: ["user_abc123"],
          },
        },
        expectedStatus: 401,
      },
      {
        name: "validation error — missing ids field returns 400",
        auth: true,
        request: {
          body: {},
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "Invalid request body",
        },
      },
      {
        name: "validation error — empty ids array returns 400",
        auth: true,
        request: {
          body: {
            ids: [],
          },
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "Invalid request body",
        },
      },
      {
        name: "validation error — ids array exceeds max of 100 returns 400",
        auth: true,
        request: {
          body: {
            ids: Array.from({ length: 101 }, (_, i) => `user_${i}`),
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
