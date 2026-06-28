import { beforeEach, describe, expect, it, vi } from "vitest"

import { auth } from "../src/auth"
import { db } from "../src/db"
import { makeJsonRequest, TEST_SESSION } from "./helpers"

beforeEach(() => {
  vi.mocked(auth.api.getSession).mockResolvedValue(null)
})

// ---------------------------------------------------------------------------
// Helper: build a mock DB row for a collected entry.
//
// These rows are returned by `db.execute()` when the handler performs the
// `SELECT ... FROM entries INNER JOIN collections ...` query.
// After Task #3's fix, the SELECT will include `collectionCreatedAt` (from
// collectionsTable.createdAt) and `collectionView` (from collectionsTable.view).
// ---------------------------------------------------------------------------
function makeCollectedRow(
  overrides: {
    entryId?: string
    feedId?: string
    title?: string
    collectionCreatedAt?: Date
    readEntryId?: string | null
    subView?: number
    collectionView?: number
  } = {},
) {
  return {
    // Entry fields (prefixed entryXxx in selectCols)
    entryId: overrides.entryId ?? "e1",
    entryFeedId: overrides.feedId ?? "feed_1",
    entryTitle: overrides.title ?? "Test Entry",
    entryUrl: "https://example.com/entry",
    entryDescription: null,
    entryGuid: "https://example.com/entry",
    entryAuthor: null,
    entryAuthorUrl: null,
    entryAuthorAvatar: null,
    entryLanguage: null,
    entryMedia: null,
    entryCategories: null,
    entryAttachments: null,
    entryExtra: null,
    entrySummary: null,
    entrySources: null,
    entryInsertedAt: new Date("2026-06-01T00:00:00.000Z"),
    entryPublishedAt: new Date("2026-06-01T00:00:00.000Z"),
    // Feed fields (prefixed feedXxx in selectCols)
    feedId: overrides.feedId ?? "feed_1",
    feedUrl: "https://example.com/feed.xml",
    feedTitle: "Test Feed",
    feedDescription: "A test feed",
    feedSiteUrl: "https://example.com",
    feedImage: null,
    feedErrorMessage: null,
    feedErrorAt: null,
    feedOwnerUserId: null,
    // Subscription fields (subXxx)
    subView: overrides.subView ?? overrides.collectionView ?? 0,
    subCategory: null,
    subTitle: null,
    // Read status
    readEntryId: overrides.readEntryId ?? null,
    // Collection fields — added by Task #3 fix
    collectionCreatedAt: overrides.collectionCreatedAt ?? new Date("2026-06-10T00:00:00.000Z"),
    collectionView: overrides.collectionView ?? 0,
  }
}

// ---------------------------------------------------------------------------
// POST /entries — isCollection=true: collections timeline
// ---------------------------------------------------------------------------
describe("POST /entries — isCollection=true (collections timeline)", () => {
  // Test 1: Only collected entries returned
  it("returns only entries present in user's collections", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)

    // Mock: 2 collected entries (the handler's innerJoin filters to these)
    const row1 = makeCollectedRow({
      entryId: "collected_e1",
      feedId: "feed_A",
      title: "Collected Entry 1",
      collectionCreatedAt: new Date("2026-06-20T00:00:00.000Z"),
    })
    const row2 = makeCollectedRow({
      entryId: "collected_e2",
      feedId: "feed_B",
      title: "Collected Entry 2",
      collectionCreatedAt: new Date("2026-06-19T00:00:00.000Z"),
    })
    vi.mocked((db as any).execute).mockResolvedValueOnce([row1, row2])

    const { status, body } = await makeJsonRequest("POST", "/entries", {
      auth: true,
      body: { isCollection: true, limit: 50 },
    })

    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(Array.isArray(body.data)).toBe(true)
    // Only the 2 collected entries should be returned (not all 5 in the hypothetical table)
    expect(body.data).toHaveLength(2)
    expect(body.data[0].entries.id).toBe("collected_e1")
    expect(body.data[1].entries.id).toBe("collected_e2")
  })

  // Test 2: Response includes collections.createdAt
  it("response includes collections.createdAt for each entry", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)

    const collectedAt = new Date("2026-06-15T12:30:00.000Z")
    vi.mocked((db as any).execute).mockResolvedValueOnce([
      makeCollectedRow({ entryId: "e1", collectionCreatedAt: collectedAt }),
    ])

    const { status, body } = await makeJsonRequest("POST", "/entries", {
      auth: true,
      body: { isCollection: true, limit: 50 },
    })

    expect(status).toBe(200)
    expect(body.data).toHaveLength(1)
    // Each item must have a `collections` field with createdAt
    expect(body.data[0]).toHaveProperty("collections")
    expect(body.data[0].collections).toHaveProperty("createdAt")
    // JSON serialized date should round-trip correctly
    expect(new Date(body.data[0].collections.createdAt).toISOString()).toBe(
      collectedAt.toISOString(),
    )
  })

  // Test 3: Sort by collection createdAt DESC
  it("sorts results by collection createdAt DESC (most recently collected first)", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)

    const newest = new Date("2026-06-25T00:00:00.000Z")
    const middle = new Date("2026-06-20T00:00:00.000Z")
    const oldest = new Date("2026-06-15T00:00:00.000Z")

    // The DB query uses ORDER BY collections.createdAt DESC; mock returns rows in that order
    vi.mocked((db as any).execute).mockResolvedValueOnce([
      makeCollectedRow({ entryId: "e3", collectionCreatedAt: newest }),
      makeCollectedRow({ entryId: "e2", collectionCreatedAt: middle }),
      makeCollectedRow({ entryId: "e1", collectionCreatedAt: oldest }),
    ])

    const { status, body } = await makeJsonRequest("POST", "/entries", {
      auth: true,
      body: { isCollection: true, limit: 50 },
    })

    expect(status).toBe(200)
    expect(body.data).toHaveLength(3)
    // Verify descending order is preserved in the response
    expect(body.data[0].entries.id).toBe("e3")
    expect(body.data[1].entries.id).toBe("e2")
    expect(body.data[2].entries.id).toBe("e1")
    // createdAt values must be strictly descending
    const timestamps = body.data.map((item: any) => new Date(item.collections.createdAt).getTime())
    expect(timestamps[0]).toBeGreaterThan(timestamps[1])
    expect(timestamps[1]).toBeGreaterThan(timestamps[2])
  })

  // Test 4: Pagination uses createdAt cursor
  it("pagination: publishedAfter cursor fetches entries with earlier collectedAt", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)

    // Cursor date: 2026-06-15; only entries collected BEFORE this date should be returned
    const olderThanCursor = new Date("2026-06-10T00:00:00.000Z")
    vi.mocked((db as any).execute).mockResolvedValueOnce([
      makeCollectedRow({ entryId: "e_old", collectionCreatedAt: olderThanCursor }),
    ])

    const { status, body } = await makeJsonRequest("POST", "/entries", {
      auth: true,
      body: {
        isCollection: true,
        limit: 20,
        publishedAfter: "2026-06-15T00:00:00.000Z", // cursor: fetch entries collected before this
      },
    })

    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(Array.isArray(body.data)).toBe(true)
    expect(body.data).toHaveLength(1)
    expect(body.data[0].entries.id).toBe("e_old")
    // The returned entry's collection date must be before the cursor
    expect(new Date(body.data[0].collections.createdAt).getTime()).toBeLessThan(
      new Date("2026-06-15T00:00:00.000Z").getTime(),
    )
  })

  // Test 5: view parameter filters by collectionsTable.view
  it("filters by collection view when view parameter is provided", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)

    // Mock returns only view=1 entries (view=0 entries filtered at DB level)
    vi.mocked((db as any).execute).mockResolvedValueOnce([
      makeCollectedRow({ entryId: "e1", collectionView: 1, subView: 1 }),
      makeCollectedRow({ entryId: "e2", collectionView: 1, subView: 1 }),
    ])

    const { status, body } = await makeJsonRequest("POST", "/entries", {
      auth: true,
      body: { isCollection: true, view: 1, limit: 50 },
    })

    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(Array.isArray(body.data)).toBe(true)
    expect(body.data).toHaveLength(2)
    // All returned items should have view=1
    body.data.forEach((item: any) => {
      expect(item.view).toBe(1)
    })
  })

  // Test 6: read=false filter works alongside isCollection
  it("with read=false: returns only unread entries from the user's collection", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)

    // Mock: DB returns only unread entries (readEntryId=null, read entries excluded by isNull filter)
    vi.mocked((db as any).execute).mockResolvedValueOnce([
      makeCollectedRow({ entryId: "unread_e1", readEntryId: null }),
      makeCollectedRow({ entryId: "unread_e2", readEntryId: null }),
    ])

    const { status, body } = await makeJsonRequest("POST", "/entries", {
      auth: true,
      body: { isCollection: true, read: false, limit: 50 },
    })

    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(Array.isArray(body.data)).toBe(true)
    expect(body.data).toHaveLength(2)
    // All returned entries must be unread
    body.data.forEach((item: any) => {
      expect(item.read).toBe(false)
    })
  })

  // Test 7 (empty): empty collections returns { code: 0, data: [] }
  it("with empty collections returns empty array", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)

    // No collected entries for this user
    vi.mocked((db as any).execute).mockResolvedValueOnce([])

    const { status, body } = await makeJsonRequest("POST", "/entries", {
      auth: true,
      body: { isCollection: true, limit: 50 },
    })

    expect(status).toBe(200)
    expect(body).toEqual({ code: 0, data: [] })
  })
})

// ---------------------------------------------------------------------------
// POST /entries — isCollection=false / omitted: regression (normal timeline)
// ---------------------------------------------------------------------------
describe("POST /entries — isCollection=false (regression: normal timeline unchanged)", () => {
  it("normal view-based timeline still works when isCollection is false", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)

    // Normal path: subscriptions query first, then entries query
    vi.mocked((db as any).execute)
      .mockResolvedValueOnce([{ feedId: "feed_1" }]) // subscriptions lookup
      .mockResolvedValueOnce([
        {
          entryId: "normal_e1",
          entryFeedId: "feed_1",
          entryTitle: "Normal Entry",
          entryUrl: null,
          entryDescription: null,
          entryGuid: null,
          entryAuthor: null,
          entryAuthorUrl: null,
          entryAuthorAvatar: null,
          entryLanguage: null,
          entryMedia: null,
          entryCategories: null,
          entryAttachments: null,
          entryExtra: null,
          entrySummary: null,
          entrySources: null,
          entryInsertedAt: new Date("2026-06-01T00:00:00.000Z"),
          entryPublishedAt: new Date("2026-06-01T00:00:00.000Z"),
          feedId: "feed_1",
          feedUrl: "https://example.com/feed.xml",
          feedTitle: "Test Feed",
          feedDescription: null,
          feedSiteUrl: null,
          feedImage: null,
          feedErrorMessage: null,
          feedErrorAt: null,
          feedOwnerUserId: null,
          subView: 0,
          subCategory: null,
          subTitle: null,
          readEntryId: null,
        },
      ])

    const { status, body } = await makeJsonRequest("POST", "/entries", {
      auth: true,
      body: { view: 0, isCollection: false, limit: 50 },
    })

    expect(status).toBe(200)
    expect(body.code).toBe(0)
    expect(Array.isArray(body.data)).toBe(true)
    expect(body.data).toHaveLength(1)
    expect(body.data[0].entries.id).toBe("normal_e1")
    expect(body.data[0].feeds).toMatchObject({ type: "feed" })
    expect(typeof body.data[0].read).toBe("boolean")
    // Normal timeline items must NOT have a collections field
    expect(body.data[0].collections).toBeUndefined()
  })

  it("isCollection omitted: normal timeline returns entries for subscribed feeds", async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(TEST_SESSION as any)

    vi.mocked((db as any).execute)
      .mockResolvedValueOnce([{ feedId: "feed_1" }]) // subscriptions lookup
      .mockResolvedValueOnce([]) // no entries yet

    const { status, body } = await makeJsonRequest("POST", "/entries", {
      auth: true,
      body: { view: 0, limit: 50 },
    })

    expect(status).toBe(200)
    expect(body).toMatchObject({ code: 0, data: [] })
  })
})
