# Collections Timeline Query Spec

## Endpoint

```
POST /entries
```

## Bug Context

Currently `isCollection` is accepted in the request schema but **silently ignored** — the handler does not destructure it and continues querying all entries via subscriptions. This causes the "Collections" (收藏) view to show all articles instead of only bookmarked ones.

---

## Behavior When `isCollection = true`

### 1. JOIN Strategy

The query **MUST** `INNER JOIN` `collectionsTable` with the following condition:

```sql
INNER JOIN collections
  ON collections.entry_id = entries.id
 AND collections.user_id  = <session.user.id>
```

This ensures only entries the authenticated user has explicitly bookmarked are returned.

The existing `subscriptionsTable` join becomes `LEFT JOIN` (unchanged) — it is still needed to hydrate `subView`, `subCategory`, and `subTitle` columns in the response, but **must not filter** results.

### 2. Sort Order

Results **MUST** be ordered by `collectionsTable.createdAt DESC` (the time the user bookmarked the entry), **not** `entriesTable.publishedAt`.

```sql
ORDER BY collections.created_at DESC
```

### 3. Pagination Cursor (`publishedAfter`)

When `publishedAfter` is provided under a collection query, it represents the `collectionsTable.createdAt` value of the last seen entry (not `publishedAt`).

The WHERE condition must be:

```sql
collections.created_at < <publishedAfter value as timestamp>
```

`publishedBefore` is **not applicable** to collection queries and should be ignored when `isCollection=true`.

### 4. Response Shape

Each item in `data[]` **MUST** include a top-level `collections` field:

```jsonc
{
  "read": false,
  "view": 0,
  "aiScore": null,
  "from": ["feed"],
  "entries": {
    /* entry fields */
  },
  "feeds": {
    /* feed fields */
  },
  "collections": {
    "createdAt": "2024-01-15T10:30:00.000Z", // ISO 8601, collectionsTable.createdAt
  },
}
```

The `collections.createdAt` value is used by the client (`getNextPageParam` in `hooks.ts`) as the next page cursor.

### 5. `nextCursor` Derivation

When the response has more results (i.e. fetched `limit + 1` rows), `nextCursor` **MUST** be derived from the last item's `collectionsTable.createdAt`, **not** `entriesTable.publishedAt`:

```jsonc
{
  "code": 0,
  "data": [
    /* limit items */
  ],
  "nextCursor": "2024-01-10T08:00:00.000Z", // collections.createdAt of last item
}
```

### 6. `view` Parameter

When `isCollection=true`, the `view` parameter **MUST** filter by `collectionsTable.view` (the view stored at bookmark time):

```sql
AND collections.view = <view>
```

The subscriptions-based view lookup (querying `subscriptionsTable` for feed IDs matching a view) **MUST NOT** be used.

> **Rationale**: A user may have bookmarked entries from feeds they've since unsubscribed from. The bookmark's own `view` value is the authoritative filter.

### 7. `read` Parameter

The `read` parameter continues to work via `readStatusTable`, same as the non-collection path:

| `read` value | Behavior                                                               |
| ------------ | ---------------------------------------------------------------------- |
| `undefined`  | `LEFT JOIN readStatusTable` — no filter; includes both read and unread |
| `false`      | `LEFT JOIN readStatusTable` + `WHERE readStatusTable.entryId IS NULL`  |
| `true`       | `INNER JOIN readStatusTable` — only read entries                       |

### 8. `feedId` / `feedIdList` Parameters

These parameters **MUST** be ignored when `isCollection=true`. The INNER JOIN on `collectionsTable` already scopes results to the user's bookmarks; further feed ID filtering is not needed and would produce incorrect behavior for entries from unsubscribed feeds.

### 9. Empty Collections

When the user has no bookmarks (or no bookmarks matching the given `view`), the endpoint **MUST** return:

```json
{ "code": 0, "data": [] }
```

HTTP status 200. No error.

### 10. `aiSort` Compatibility

`aiSort` is **not meaningful** for collection queries and should be ignored when `isCollection=true`. Collection sort order is always `collectionsTable.createdAt DESC`.

---

## Behavior When `isCollection` is `false` or `undefined`

**No change to existing behavior.** All current logic (subscription-based feed resolution, `publishedAt` ordering, `publishedAt`-based cursor) remains exactly as-is. The `collections` field is **omitted** from response items.

---

## SQL Pseudocode for Collection Query

```sql
SELECT
  entries.*,
  feeds.*,
  subscriptions.view       AS sub_view,
  subscriptions.category   AS sub_category,
  subscriptions.title      AS sub_title,
  read_status.entry_id     AS read_entry_id,
  collections.created_at   AS collection_created_at  -- NEW
FROM entries
INNER JOIN collections
        ON collections.entry_id = entries.id
       AND collections.user_id  = :userId
       [AND collections.view = :view]         -- only when view param provided
LEFT JOIN feeds
       ON feeds.id = entries.feed_id
LEFT JOIN subscriptions
        ON subscriptions.feed_id = entries.feed_id
       AND subscriptions.user_id = :userId
LEFT JOIN read_status                         -- or INNER JOIN when read=true
        ON read_status.entry_id = entries.id
       AND read_status.user_id  = :userId
[WHERE collections.created_at < :publishedAfter]   -- pagination cursor
[AND   read_status.entry_id IS NULL]               -- only when read=false
ORDER BY collections.created_at DESC
LIMIT :limit + 1
```

---

## Acceptance Criteria

| #     | Scenario                                                        | Expected                                                                        |
| ----- | --------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| AC-1  | `POST /entries { isCollection: true }` with no bookmarks        | `{ code: 0, data: [] }`                                                         |
| AC-2  | `POST /entries { isCollection: true }` with bookmarks           | Returns only bookmarked entries, each with `collections.createdAt`              |
| AC-3  | `POST /entries { isCollection: true }` — result order           | Ordered by `collections.createdAt DESC`, not `publishedAt`                      |
| AC-4  | `POST /entries { isCollection: true, view: 0 }`                 | Filters by `collections.view = 0`                                               |
| AC-5  | `POST /entries { isCollection: true, publishedAfter: "T" }`     | Returns entries where `collections.createdAt < T`                               |
| AC-6  | `POST /entries { isCollection: true, read: false }`             | Returns unread bookmarks only                                                   |
| AC-7  | `POST /entries { isCollection: true, read: true }`              | Returns read bookmarks only                                                     |
| AC-8  | `POST /entries { isCollection: true }` with `> limit` bookmarks | Response includes `nextCursor` derived from last item's `collections.createdAt` |
| AC-9  | Entry bookmarked from an unsubscribed feed                      | Still returned (INNER JOIN on collections, not subscriptions)                   |
| AC-10 | `POST /entries` (no `isCollection`)                             | Behavior completely unchanged from current implementation                       |
| AC-11 | `POST /entries { isCollection: false }`                         | Same as AC-10 — unchanged behavior                                              |

---

## Schema Reference

### `collectionsTable` columns used

| Column      | Type        | Purpose                                              |
| ----------- | ----------- | ---------------------------------------------------- |
| `userId`    | `text`      | JOIN condition: must equal session user ID           |
| `entryId`   | `text`      | JOIN condition: must equal `entries.id`              |
| `view`      | `integer`   | Filter when `view` param is provided                 |
| `createdAt` | `timestamp` | Sort column; pagination cursor; included in response |

### Index available

```
collections_user_id_created_at_idx ON (user_id, created_at)
```

This composite index supports the expected query pattern efficiently.

---

## Client Integration Notes

- `packages/internal/store/src/modules/entry/hooks.ts` — `getNextPageParam` already reads `lastEntry?.collections?.createdAt` for collection queries and passes it as `publishedAfter` on the next page request. The server must populate this field for pagination to work.
- `node_modules/@follow-app/client-sdk/src/modules/entries/types.ts` — `EntryExtraResponse.collections` is typed as `{ createdAt: DateISOString }` (optional). The server response must match this shape.
