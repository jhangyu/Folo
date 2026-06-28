import type { ApiEndpointSpec } from "./auth.spec"

/**
 * API specs for /lists endpoints
 * Reference: docs/logs/2026-06-24/backend-api-requirements.md Section 6
 * Source route: apps/forage/src/routes/lists.ts
 *
 * ListSchema fields: id, title, description, view, image, fee, feedIds, ownerUserId, owner
 */
export const listsSpecs: ApiEndpointSpec[] = [
  // ──────────────────────────────────────────────
  // GET /lists/:id — get list by ID
  // ──────────────────────────────────────────────
  {
    method: "GET",
    path: "/lists/:id",
    description: "Fetch a single list by its ID",
    cases: [
      {
        name: "happy path — returns list data for a valid list ID",
        auth: true,
        request: {
          params: { id: "list_abc123" },
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: {
            list: {
              id: "list_abc123",
              title: "My Tech List",
              description: "A curated list of tech feeds",
              view: 0,
              image: null,
              fee: 0,
              feedIds: ["feed_abc123", "feed_def456"],
              ownerUserId: "user_xyz789",
              owner: { id: "user_xyz789", name: "Alice" },
            },
          },
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          params: { id: "list_abc123" },
        },
        expectedStatus: 401,
      },
      {
        name: "not found — non-existent list ID returns 404",
        auth: true,
        request: {
          params: { id: "list_nonexistent" },
        },
        expectedStatus: 404,
        expectedBody: {
          code: 404,
          message: "List not found",
        },
      },
    ],
  },

  // ──────────────────────────────────────────────
  // GET /lists — get all lists (own or by user)
  // ──────────────────────────────────────────────
  {
    method: "GET",
    path: "/lists",
    description: "Fetch all lists owned by the authenticated user, or by a specified userId",
    cases: [
      {
        name: "happy path — returns all lists for the authenticated user",
        auth: true,
        request: {},
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: [
            {
              id: "list_abc123",
              title: "My Tech List",
              view: 0,
              fee: 0,
              feedIds: [],
              ownerUserId: "user_xyz789",
            },
          ],
        },
      },
      {
        name: "happy path — returns lists for a specified userId",
        auth: true,
        request: {
          query: { userId: "user_other123" },
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: [],
        },
      },
      {
        name: "happy path — returns empty array when user has no lists",
        auth: true,
        request: {},
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: [],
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
  // POST /lists — create list
  // ──────────────────────────────────────────────
  {
    method: "POST",
    path: "/lists",
    description: "Create a new list with a title, view type, and fee",
    cases: [
      {
        name: "happy path — creates list with required fields and returns created ListSchema",
        auth: true,
        request: {
          body: {
            title: "My New List",
            view: 0,
            fee: 0,
          },
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: {
            id: "list_new123",
            title: "My New List",
            description: null,
            view: 0,
            image: null,
            fee: 0,
            feedIds: [],
            ownerUserId: "user_xyz789",
          },
        },
      },
      {
        name: "happy path — creates list with all optional fields",
        auth: true,
        request: {
          body: {
            title: "Premium List",
            description: "A premium curated list",
            image: "https://example.com/image.png",
            view: 1,
            fee: 500,
          },
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: {
            id: "list_new456",
            title: "Premium List",
            description: "A premium curated list",
            view: 1,
            fee: 500,
          },
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          body: {
            title: "My New List",
            view: 0,
            fee: 0,
          },
        },
        expectedStatus: 401,
      },
      {
        name: "validation error — missing title returns 400",
        auth: true,
        request: {
          body: {
            view: 0,
            fee: 0,
          },
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "title, view and fee are required",
        },
      },
      {
        name: "validation error — missing fee returns 400",
        auth: true,
        request: {
          body: {
            title: "My New List",
            view: 0,
          },
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "title, view and fee are required",
        },
      },
      {
        name: "validation error — view out of range (>5) returns 400",
        auth: true,
        request: {
          body: {
            title: "My New List",
            view: 99,
            fee: 0,
          },
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "title, view and fee are required",
        },
      },
    ],
  },

  // ──────────────────────────────────────────────
  // PATCH /lists — update list
  // ──────────────────────────────────────────────
  {
    method: "PATCH",
    path: "/lists",
    description: "Update an existing list's metadata (title, description, image, view, fee)",
    cases: [
      {
        name: "happy path — updates list title for a valid listId",
        auth: true,
        request: {
          body: {
            listId: "list_abc123",
            title: "Updated Title",
          },
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: null,
        },
      },
      {
        name: "happy path — updates multiple fields at once",
        auth: true,
        request: {
          body: {
            listId: "list_abc123",
            title: "Updated Title",
            description: "New description",
            fee: 100,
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
            listId: "list_abc123",
            title: "Updated Title",
          },
        },
        expectedStatus: 401,
      },
      {
        name: "validation error — missing listId returns 400",
        auth: true,
        request: {
          body: {
            title: "Updated Title",
          },
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "listId is required",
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
          message: "listId is required",
        },
      },
    ],
  },

  // ──────────────────────────────────────────────
  // DELETE /lists — delete list
  // ──────────────────────────────────────────────
  {
    method: "DELETE",
    path: "/lists",
    description: "Delete a list by its ID",
    cases: [
      {
        name: "happy path — deletes list for a valid listId",
        auth: true,
        request: {
          body: {
            listId: "list_abc123",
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
            listId: "list_abc123",
          },
        },
        expectedStatus: 401,
      },
      {
        name: "validation error — missing listId returns 400",
        auth: true,
        request: {
          body: {},
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "listId is required",
        },
      },
    ],
  },

  // ──────────────────────────────────────────────
  // POST /lists/feeds — add feed(s) to list
  // ──────────────────────────────────────────────
  {
    method: "POST",
    path: "/lists/feeds",
    description: "Associate one or more feeds with a list",
    cases: [
      {
        name: "happy path — adds a single feed to a list via feedId",
        auth: true,
        request: {
          body: {
            listId: "list_abc123",
            feedId: "feed_xyz789",
          },
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: [{ feedId: "feed_xyz789", listId: "list_abc123" }],
        },
      },
      {
        name: "happy path — adds multiple feeds to a list via feedIds array",
        auth: true,
        request: {
          body: {
            listId: "list_abc123",
            feedIds: ["feed_xyz789", "feed_uvw456"],
          },
        },
        expectedStatus: 200,
        expectedBody: {
          code: 0,
          data: [
            { feedId: "feed_xyz789", listId: "list_abc123" },
            { feedId: "feed_uvw456", listId: "list_abc123" },
          ],
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          body: {
            listId: "list_abc123",
            feedId: "feed_xyz789",
          },
        },
        expectedStatus: 401,
      },
      {
        name: "validation error — missing listId returns 400",
        auth: true,
        request: {
          body: {
            feedId: "feed_xyz789",
          },
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "listId is required",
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
          message: "listId is required",
        },
      },
    ],
  },

  // ──────────────────────────────────────────────
  // DELETE /lists/feeds — remove feed from list
  // ──────────────────────────────────────────────
  {
    method: "DELETE",
    path: "/lists/feeds",
    description: "Remove a single feed from a list",
    cases: [
      {
        name: "happy path — removes feed from list for valid listId and feedId",
        auth: true,
        request: {
          body: {
            listId: "list_abc123",
            feedId: "feed_xyz789",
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
            listId: "list_abc123",
            feedId: "feed_xyz789",
          },
        },
        expectedStatus: 401,
      },
      {
        name: "validation error — missing feedId returns 400",
        auth: true,
        request: {
          body: {
            listId: "list_abc123",
          },
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "listId and feedId are required",
        },
      },
      {
        name: "validation error — missing listId returns 400",
        auth: true,
        request: {
          body: {
            feedId: "feed_xyz789",
          },
        },
        expectedStatus: 400,
        expectedBody: {
          code: 400,
          message: "listId and feedId are required",
        },
      },
    ],
  },
]
