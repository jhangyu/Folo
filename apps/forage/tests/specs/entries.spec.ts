import type { ApiEndpointSpec } from "./auth.spec"

/**
 * API specs for entry endpoints.
 * Source: docs/logs/2026-06-24/backend-api-requirements.md Section 7
 * Route: /entries (apps/forage/src/routes/entries.ts)
 *
 * Auth notes:
 *  - POST /entries/preview — PUBLIC endpoint, no auth required
 *  - POST /entries/stream  — auth required; response is NDJSON (Content-Type: application/x-ndjson)
 *                               each line is a JSON object: { id: string, content: string, description: string }
 *  - All other endpoints require session cookie auth
 *  - attachments[].size_in_bytes is a string (e.g. "0"), not a number — this follows RSS spec
 *  - media[].width and media[].height are optional — some items only have url + type
 */
export const entriesSpecs: ApiEndpointSpec[] = [
  // -----------------------------------------------------------------------
  // GET /entries — get single entry by ID
  // -----------------------------------------------------------------------
  {
    method: "GET",
    path: "/entries",
    description: "Get a single entry by ID, including feed schema and optional settings",
    cases: [
      {
        name: "happy path — returns entry with feeds and settings for valid id",
        request: {
          query: { id: "entry_abc123" },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: {
            feeds: {
              type: "feed",
              id: "feed_xyz",
              url: "https://example.com/feed.xml",
              title: "Example Feed",
              description: "Example feed description",
              siteUrl: "https://example.com",
              image: null,
              errorMessage: null,
              errorAt: null,
              ownerUserId: null,
            },
            entries: {
              feedId: "feed_xyz",
              id: "entry_abc123",
              title: "Example Entry",
              url: "https://example.com/entry-1",
              content: "<p>Full HTML content</p>",
              description: "Short description",
              guid: "https://example.com/entry-1",
              author: "Author Name",
              authorUrl: null,
              authorAvatar: null,
              insertedAt: "2026-06-24T00:00:00.000Z",
              publishedAt: "2026-06-24T00:00:00.000Z",
              media: [],
              categories: null,
              attachments: null,
              extra: {},
              language: null,
              summary: null,
            },
            settings: {},
          },
        },
      },
      {
        name: "happy path — returns null data when entry does not exist",
        request: {
          query: { id: "entry_nonexistent" },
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
          query: { id: "entry_abc123" },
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
  // POST /entries — list entries (timeline)
  // -----------------------------------------------------------------------
  {
    method: "POST",
    path: "/entries",
    description: "List entries matching EntryListRequest criteria with cursor-based pagination",
    cases: [
      {
        name: "happy path — returns entries for given view with default limit 50",
        request: {
          body: {
            view: 0,
            limit: 50,
          },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          // Each item is a composite object — entry data nested under `entries`, feed under `feeds`
          data: [
            {
              read: false,
              view: 0,
              aiScore: null,
              from: ["feed"], // from DB sources column; defaults to ["feed"], may include list IDs
              entries: {
                id: "",
                title: "",
                url: "",
                description: "",
                guid: "",
                author: null,
                authorUrl: null,
                authorAvatar: null,
                insertedAt: "",
                publishedAt: "",
                media: null,
                categories: null,
                attachments: null,
                extra: null,
                language: null,
                summary: null,
              },
              feeds: {
                type: "feed",
                id: "",
                url: "",
                title: "",
                description: "",
                siteUrl: "",
                image: null,
                errorMessage: null,
                errorAt: null,
                ownerUserId: null,
              },
              // subscriptions is conditionally present — omitted when both subCategory and subTitle are null
              subscriptions: {
                category: null,
                title: null,
              },
              settings: {},
            },
          ],
        },
      },
      {
        name: "happy path — returns entries filtered by feedId and read status",
        request: {
          body: {
            feedId: "feed_xyz",
            read: false,
            limit: 20,
          },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: [
            {
              read: false,
              view: 0,
              aiScore: null,
              from: ["feed"], // from DB sources column; defaults to ["feed"], may include list IDs
              entries: {
                id: "",
                title: "",
                url: "",
                description: "",
                guid: "",
                author: null,
                authorUrl: null,
                authorAvatar: null,
                insertedAt: "",
                publishedAt: "",
                media: null,
                categories: null,
                attachments: null,
                extra: null,
                language: null,
                summary: null,
              },
              feeds: {
                type: "feed",
                id: "",
                url: "",
                title: "",
                description: "",
                siteUrl: "",
                image: null,
                errorMessage: null,
                errorAt: null,
                ownerUserId: null,
              },
              // subscriptions is conditionally present — omitted when both subCategory and subTitle are null
              subscriptions: {
                category: null,
                title: null,
              },
              settings: {},
            },
          ],
        },
      },
      {
        name: "happy path — returns collected entries when isCollection=true",
        request: {
          body: {
            isCollection: true,
            limit: 50,
          },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: [
            {
              read: false,
              view: 0,
              aiScore: null,
              from: ["feed"], // from DB sources column; defaults to ["feed"], may include list IDs
              entries: {
                id: "",
                title: "",
                url: "",
                description: "",
                guid: "",
                author: null,
                authorUrl: null,
                authorAvatar: null,
                insertedAt: "",
                publishedAt: "",
                media: null,
                categories: null,
                attachments: null,
                extra: null,
                language: null,
                summary: null,
              },
              feeds: {
                type: "feed",
                id: "",
                url: "",
                title: "",
                description: "",
                siteUrl: "",
                image: null,
                errorMessage: null,
                errorAt: null,
                ownerUserId: null,
              },
              // subscriptions is conditionally present — omitted when both subCategory and subTitle are null
              subscriptions: {
                category: null,
                title: null,
              },
              settings: {},
            },
          ],
        },
      },
      {
        name: "happy path — aiSort=true caps limit at 100 and disables pagination",
        request: {
          body: {
            view: 0,
            aiSort: true,
          },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: [
            {
              read: false,
              view: 0,
              aiScore: null,
              from: ["feed"], // from DB sources column; defaults to ["feed"], may include list IDs
              entries: {
                id: "",
                title: "",
                url: "",
                description: "",
                guid: "",
                author: null,
                authorUrl: null,
                authorAvatar: null,
                insertedAt: "",
                publishedAt: "",
                media: null,
                categories: null,
                attachments: null,
                extra: null,
                language: null,
                summary: null,
              },
              feeds: {
                type: "feed",
                id: "",
                url: "",
                title: "",
                description: "",
                siteUrl: "",
                image: null,
                errorMessage: null,
                errorAt: null,
                ownerUserId: null,
              },
              // subscriptions is conditionally present — omitted when both subCategory and subTitle are null
              subscriptions: {
                category: null,
                title: null,
              },
              settings: {},
            },
          ],
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          body: { view: 0 },
        },
        expectedStatus: 401,
        expectedResponse: { code: 401 },
      },
      {
        name: "validation error — feedIdList exceeds max of 100 items returns 400",
        request: {
          body: {
            feedIdList: Array.from({ length: 101 }, (_, i) => `feed_${i}`),
            limit: 50,
          },
        },
        expectedStatus: 400,
        expectedResponse: {
          code: 400,
          message: "Invalid request body",
        },
      },
      {
        name: "validation error — limit exceeds max of 200 returns 400",
        request: {
          body: {
            view: 0,
            limit: 201,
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

  // -----------------------------------------------------------------------
  // POST /entries/preview — preview entry (PUBLIC — no auth required)
  // -----------------------------------------------------------------------
  {
    method: "POST",
    path: "/entries/preview",
    description: "Preview a public entry by ID (public/SSR endpoint — no authentication required)",
    cases: [
      {
        name: "happy path — returns public entry data for valid id",
        request: {
          body: { id: "entry_abc123" },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: {
            id: "entry_abc123",
            title: "Example Public Entry",
            publishedAt: "2026-06-24T00:00:00.000Z",
          },
        },
      },
      {
        name: "happy path — unauthenticated request succeeds (no auth required)",
        auth: false,
        request: {
          body: { id: "entry_abc123" },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: null,
        },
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
  // GET /entries/readability — get readability-cleaned content
  // -----------------------------------------------------------------------
  {
    method: "GET",
    path: "/entries/readability",
    description: "Get readability-cleaned HTML content for an entry",
    cases: [
      {
        name: "happy path — returns readability content for valid entry id",
        request: {
          query: { id: "entry_abc123" },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: {
            content: "<article><p>Cleaned readable content</p></article>",
          },
        },
      },
      {
        name: "happy path — returns 404 when readability content is unavailable",
        request: {
          query: { id: "entry_no_readability" },
        },
        expectedStatus: 404,
        expectedResponse: {
          code: 404,
          message: "Entry not found",
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          query: { id: "entry_abc123" },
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
  // GET /entries/transcription — get audio/video transcription
  // -----------------------------------------------------------------------
  {
    method: "GET",
    path: "/entries/transcription",
    description: "Get audio/video transcription for an entry by URL",
    cases: [
      {
        name: "happy path — returns srt and duration for valid url",
        request: {
          query: { url: "https://example.com/audio.mp3" },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: {
            srt: "1\n00:00:00,000 --> 00:00:05,000\nHello world\n",
            duration: 5,
          },
        },
      },
      {
        name: "happy path — returns null when transcription is unavailable",
        request: {
          query: { url: "https://example.com/no-transcription.mp3" },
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
          query: { url: "https://example.com/audio.mp3" },
        },
        expectedStatus: 401,
        expectedResponse: { code: 401 },
      },
      {
        name: "validation error — missing url query parameter returns 400",
        request: {
          query: {},
        },
        expectedStatus: 400,
        expectedResponse: {
          code: 400,
          message: "url is required",
        },
      },
    ],
  },

  // -----------------------------------------------------------------------
  // POST /entries/stream — stream entry content as NDJSON (max 30 ids)
  //
  // Response format: Content-Type: application/x-ndjson
  // Each newline-delimited line is a JSON object: { id: string, content: string, description: string }
  // -----------------------------------------------------------------------
  {
    method: "POST",
    path: "/entries/stream",
    description:
      "Stream entry content as NDJSON — each line is { id: string, content: string, description: string } (max 30 ids per request)",
    cases: [
      {
        name: "happy path — streams NDJSON with one { id, content, description } line per requested id",
        request: {
          body: {
            ids: ["entry_abc123", "entry_def456"],
          },
        },
        expectedStatus: 200,
        expectedResponse: {
          contentType: "application/x-ndjson",
          // Each newline-delimited line: { "id": "<entryId>", "content": "<htmlString>", "description": "<shortDesc>" }
          ndjsonLines: [
            { id: "entry_abc123", content: "", description: "" },
            { id: "entry_def456", content: "", description: "" },
          ],
        },
      },
      {
        name: "happy path — streams single entry NDJSON line for one id",
        request: {
          body: {
            ids: ["entry_abc123"],
          },
        },
        expectedStatus: 200,
        expectedResponse: {
          contentType: "application/x-ndjson",
          ndjsonLines: [{ id: "entry_abc123", content: "", description: "" }],
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          body: { ids: ["entry_abc123"] },
        },
        expectedStatus: 401,
        expectedResponse: { code: 401 },
      },
      {
        name: "validation error — ids array exceeds max of 30 returns 400",
        request: {
          body: {
            ids: Array.from({ length: 31 }, (_, i) => `entry_${i}`),
          },
        },
        expectedStatus: 400,
        expectedResponse: {
          code: 400,
          message: "ids array (max 30) is required",
        },
      },
      {
        name: "validation error — missing ids field in body returns 400",
        request: {
          body: {},
        },
        expectedStatus: 400,
        expectedResponse: {
          code: 400,
          message: "ids array (max 30) is required",
        },
      },
    ],
  },

  // -----------------------------------------------------------------------
  // GET /entries/check-new — check for new entries
  // -----------------------------------------------------------------------
  {
    method: "GET",
    path: "/entries/check-new",
    description: "Check whether new entries have been inserted after a given timestamp",
    cases: [
      {
        name: "happy path — returns has_new=false when no new entries exist",
        request: {
          query: { insertedAfter: "1719187200000" },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: {
            has_new: false,
            lastest_at: null,
            entry_id: null,
          },
        },
      },
      {
        name: "happy path — returns has_new=true with lastest_at and entry_id when new entries exist",
        request: {
          query: { insertedAfter: "1719100800000", view: "0", feedId: "feed_xyz" },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: {
            has_new: true,
            lastest_at: "2026-06-24T00:00:00.000Z",
            entry_id: "entry_abc123",
          },
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          query: { insertedAfter: "1719187200000" },
        },
        expectedStatus: 401,
        expectedResponse: { code: 401 },
      },
      {
        name: "validation error — missing insertedAfter query parameter returns 400",
        request: {
          query: {},
        },
        expectedStatus: 400,
        expectedResponse: {
          code: 400,
          message: "insertedAfter is required",
        },
      },
      {
        name: "validation error — view out of valid range (0-5) returns 400",
        request: {
          query: { insertedAfter: "1719187200000", view: "99" },
        },
        expectedStatus: 400,
        expectedResponse: {
          code: 400,
          message: "Invalid query parameters",
        },
      },
    ],
  },

  // -----------------------------------------------------------------------
  // POST /entries/tags/query — query entries by tags
  // -----------------------------------------------------------------------
  {
    method: "POST",
    path: "/entries/tags/query",
    description:
      "Query entries by schemaOrgCategories or mediaTopics tags with optional text match",
    cases: [
      {
        name: "happy path — returns entries matching schemaOrgCategories tags",
        request: {
          body: {
            tags: {
              schemaOrgCategories: ["Technology", "Science"],
            },
            limit: 20,
          },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: [],
        },
      },
      {
        name: "happy path — returns entries with combined tag filters and text match",
        request: {
          body: {
            tags: {
              schemaOrgCategories: ["Technology"],
              mediaTopics: ["AI"],
            },
            match: "neural network",
            limit: 50,
            feedId: "feed_xyz",
            withContent: true,
          },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: [],
        },
      },
      {
        name: "happy path — returns entries with cursor-based pagination",
        request: {
          body: {
            tags: { mediaTopics: ["Sports"] },
            limit: 10,
            cursor: "2026-06-20T00:00:00.000Z",
          },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: [],
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          body: {
            tags: { schemaOrgCategories: ["Technology"] },
          },
        },
        expectedStatus: 401,
        expectedResponse: { code: 401 },
      },
      {
        name: "validation error — invalid tags body (not an object) returns 400",
        request: {
          body: {
            tags: "Technology",
          },
        },
        expectedStatus: 400,
        expectedResponse: {
          code: 400,
          message: "Invalid request body",
        },
      },
      {
        name: "validation error — limit exceeds max of 200 returns 400",
        request: {
          body: {
            tags: { schemaOrgCategories: ["Technology"] },
            limit: 201,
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

  // -----------------------------------------------------------------------
  // GET /entries/read-histories/:id — get read history for entry
  // -----------------------------------------------------------------------
  {
    method: "GET",
    path: "/entries/read-histories/:id",
    description: "Get paginated read history for a specific entry (cursor-based pagination)",
    cases: [
      {
        name: "happy path — returns read history with users and readCount for entry id",
        request: {
          params: { id: "entry_abc123" },
          query: {},
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: {
            users: [],
            total: 0,
            entryReadHistories: {
              userIds: [],
              readCount: 0,
            },
            nextCursor: null,
          },
        },
      },
      {
        name: "happy path — returns next page using cursor with custom page size",
        request: {
          params: { id: "entry_abc123" },
          query: { cursor: "cursor_opaque_token", size: "5" },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: {
            users: [],
            total: 0,
            entryReadHistories: {
              userIds: [],
              readCount: 0,
            },
            nextCursor: null,
          },
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          params: { id: "entry_abc123" },
          query: {},
        },
        expectedStatus: 401,
        expectedResponse: { code: 401 },
      },
      {
        name: "validation error — size exceeds max of 50 returns 400",
        request: {
          params: { id: "entry_abc123" },
          query: { size: "51" },
        },
        expectedStatus: 400,
        expectedResponse: {
          code: 400,
          message: "Invalid query parameters",
        },
      },
    ],
  },

  // -----------------------------------------------------------------------
  // GET /entries/inbox — get inbox entry by ID
  // -----------------------------------------------------------------------
  {
    method: "GET",
    path: "/entries/inbox",
    description: "Get a single inbox entry by ID, including feeds and entries schemas",
    cases: [
      {
        name: "happy path — returns inbox entry with feeds and entries for valid id",
        request: {
          query: { id: "inbox_entry_abc123" },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: {
            feeds: {
              id: "inbox_xyz",
              handle: "my-inbox",
            },
            entries: {
              id: "inbox_entry_abc123",
              title: "Inbox Entry Title",
            },
          },
        },
      },
      {
        name: "happy path — returns null when inbox entry does not exist",
        request: {
          query: { id: "inbox_entry_nonexistent" },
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
          query: { id: "inbox_entry_abc123" },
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
  // POST /entries/inbox — list inbox entries
  // -----------------------------------------------------------------------
  {
    method: "POST",
    path: "/entries/inbox",
    description: "List inbox entries for a given inboxId with optional read filter and pagination",
    cases: [
      {
        name: "happy path — returns inbox entries for given inboxId",
        request: {
          body: {
            inboxId: "inbox_xyz",
            limit: 50,
          },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: [],
        },
      },
      {
        name: "happy path — returns unread inbox entries with cursor pagination",
        request: {
          body: {
            inboxId: "inbox_xyz",
            read: false,
            limit: 20,
            publishedAfter: "2026-06-20T00:00:00.000Z",
          },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: [],
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          body: { inboxId: "inbox_xyz" },
        },
        expectedStatus: 401,
        expectedResponse: { code: 401 },
      },
      {
        name: "validation error — missing inboxId in body returns 400",
        request: {
          body: {},
        },
        expectedStatus: 400,
        expectedResponse: {
          code: 400,
          message: "inboxId is required",
        },
      },
      {
        name: "validation error — limit exceeds max of 200 returns 400",
        request: {
          body: {
            inboxId: "inbox_xyz",
            limit: 201,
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

  // -----------------------------------------------------------------------
  // DELETE /entries/inbox — delete inbox entry
  // -----------------------------------------------------------------------
  {
    method: "DELETE",
    path: "/entries/inbox",
    description: "Delete a specific inbox entry by entryId",
    cases: [
      {
        name: "happy path — deletes inbox entry and returns EmptyResponse",
        request: {
          body: { entryId: "inbox_entry_abc123" },
        },
        expectedStatus: 200,
        expectedResponse: {
          code: 0,
          data: {},
        },
      },
      {
        name: "auth failure — unauthenticated request returns 401",
        auth: false,
        request: {
          body: { entryId: "inbox_entry_abc123" },
        },
        expectedStatus: 401,
        expectedResponse: { code: 401 },
      },
      {
        name: "validation error — missing entryId in body returns 400",
        request: {
          body: {},
        },
        expectedStatus: 400,
        expectedResponse: {
          code: 400,
          message: "entryId is required",
        },
      },
    ],
  },
]
