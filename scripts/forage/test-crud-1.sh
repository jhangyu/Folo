#!/usr/bin/env bash
# Test authenticated CRUD: feeds, subscriptions, categories, lists
set -euo pipefail
source "$(dirname "$0")/test-lib.sh"

BASE="${1:-http://localhost:3000}"
require_server "$BASE"

echo "=== CRUD Tests Part 1 — Feeds, Subscriptions, Categories, Lists ==="
echo ""

# Set up auth (creates test user, captures cookie jar)
auth_setup "$BASE"
trap 'rm -f "${OPML_TMP:-}"; auth_cleanup' EXIT

# ─────────────────────────────────────────────────────────────────────────────
# Feeds (/feeds)
# Actual routes: GET /, GET /analytics, POST /refresh, POST /reset,
#                GET /claim/message, POST /claim/challenge, GET /claim/list
# ─────────────────────────────────────────────────────────────────────────────
echo "--- Feeds ---"
echo ""

# GET /feeds — no params → 400 (id or url is required)
RESP=$(auth_curl "$BASE" -X GET "${BASE}/feeds")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /feeds (no params → 400)" 400 "$CODE" "$BODY"

# GET /feeds?id=nonexistent → 404
RESP=$(auth_curl "$BASE" -X GET "${BASE}/feeds?id=nonexistent-feed-id-00000")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /feeds?id=nonexistent" 404 "$CODE" "$BODY"

# GET /feeds?url=nonexistent → 404
RESP=$(auth_curl "$BASE" -X GET \
  "${BASE}/feeds?url=https%3A%2F%2Fno-such-feed.invalid%2Ffeed.xml")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /feeds?url=nonexistent" 404 "$CODE" "$BODY"

# GET /feeds/analytics?id=nonexistent → 200 (empty analytics object)
RESP=$(auth_curl "$BASE" -X GET "${BASE}/feeds/analytics?id=nonexistent-id-00000")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /feeds/analytics?id=nonexistent" 200 "$CODE" "$BODY"

# GET /feeds/analytics — missing id → 400
RESP=$(auth_curl "$BASE" -X GET "${BASE}/feeds/analytics")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /feeds/analytics (missing id → 400)" 400 "$CODE" "$BODY"

# GET /feeds/claim/message?feedId=test → 200 (returns challenge message)
RESP=$(auth_curl "$BASE" -X GET "${BASE}/feeds/claim/message?feedId=test-feed-id-12345")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /feeds/claim/message" 200 "$CODE" "$BODY"

# GET /feeds/claim/message — missing feedId → 400
RESP=$(auth_curl "$BASE" -X GET "${BASE}/feeds/claim/message")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /feeds/claim/message (missing feedId → 400)" 400 "$CODE" "$BODY"

# GET /feeds/claim/list → 200 (user's claimed feeds — empty for new user)
RESP=$(auth_curl "$BASE" -X GET "${BASE}/feeds/claim/list")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /feeds/claim/list" 200 "$CODE" "$BODY"

# POST /feeds/refresh — missing id → 400
RESP=$(auth_curl "$BASE" -X POST "${BASE}/feeds/refresh" \
  -H "Content-Type: application/json" \
  -d '{}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /feeds/refresh (missing id → 400)" 400 "$CODE" "$BODY"

# POST /feeds/refresh — nonexistent feed → 404, no 5xx
RESP=$(auth_curl "$BASE" -X POST "${BASE}/feeds/refresh" \
  -H "Content-Type: application/json" \
  -d '{"id":"nonexistent-feed-id-00000"}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check_no_5xx "POST /feeds/refresh (nonexistent feed)" "$CODE"

# POST /feeds/reset — nonexistent feed → 404, no 5xx
RESP=$(auth_curl "$BASE" -X POST "${BASE}/feeds/reset" \
  -H "Content-Type: application/json" \
  -d '{"id":"nonexistent-feed-id-00000"}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check_no_5xx "POST /feeds/reset (nonexistent feed)" "$CODE"

# POST /feeds/claim/challenge — nonexistent feed → 404, no 5xx
RESP=$(auth_curl "$BASE" -X POST "${BASE}/feeds/claim/challenge" \
  -H "Content-Type: application/json" \
  -d '{"feedId":"nonexistent-feed-id-00000"}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check_no_5xx "POST /feeds/claim/challenge (nonexistent feed)" "$CODE"

# ─────────────────────────────────────────────────────────────────────────────
# Subscriptions (/subscriptions)
# Actual routes: GET /, POST /, PATCH /, DELETE /,
#                PATCH /batch, POST /parse-opml, POST /import, GET /export
# ─────────────────────────────────────────────────────────────────────────────
echo ""
echo "--- Subscriptions ---"
echo ""

# GET /subscriptions → 200
RESP=$(auth_curl "$BASE" -X GET "${BASE}/subscriptions")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /subscriptions" 200 "$CODE" "$BODY"

# POST /subscriptions — subscribe by URL (creates feed row automatically)
RESP=$(auth_curl "$BASE" -X POST "${BASE}/subscriptions" \
  -H "Content-Type: application/json" \
  -d '{"url":"https://example.com/test-crud1-feed.xml","view":0,"isPrivate":false}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /subscriptions (subscribe by URL)" 200 "$CODE" "$BODY"

# Capture feedId for downstream tests (categories, batch, cleanup)
SUB_FEED_ID=$(echo "$BODY" | python3 -c "
import sys, json
try:
    d = json.load(sys.stdin)
    feed = d.get('data', {}).get('feed') or {}
    print(feed.get('id', '') or '')
except Exception:
    print('')
" 2>/dev/null || echo "")
echo "  INFO  Captured feedId: ${SUB_FEED_ID:-<not captured>}"

# POST /subscriptions — missing required fields (view, isPrivate) → 400
RESP=$(auth_curl "$BASE" -X POST "${BASE}/subscriptions" \
  -H "Content-Type: application/json" \
  -d '{"url":"https://example.com/another.xml"}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /subscriptions (missing view/isPrivate → 400)" 400 "$CODE" "$BODY"

# POST /subscriptions — no feedId/listId/url → 400
RESP=$(auth_curl "$BASE" -X POST "${BASE}/subscriptions" \
  -H "Content-Type: application/json" \
  -d '{"view":0,"isPrivate":false}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /subscriptions (no feed target → 400)" 400 "$CODE" "$BODY"

# PATCH /subscriptions — update category & isPrivate
RESP=$(auth_curl "$BASE" -X PATCH "${BASE}/subscriptions" \
  -H "Content-Type: application/json" \
  -d "{\"feedId\":\"${SUB_FEED_ID:-nonexistent-id-00000}\",\"category\":\"CRUDTest\",\"isPrivate\":true}")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check_no_5xx "PATCH /subscriptions (update settings)" "$CODE"

# PATCH /subscriptions — missing feedId and listId → 400
RESP=$(auth_curl "$BASE" -X PATCH "${BASE}/subscriptions" \
  -H "Content-Type: application/json" \
  -d '{"category":"NoTarget"}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "PATCH /subscriptions (missing feedId/listId → 400)" 400 "$CODE" "$BODY"

# GET /subscriptions?view=0 — filtered by view → 200
RESP=$(auth_curl "$BASE" -X GET "${BASE}/subscriptions?view=0")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /subscriptions?view=0" 200 "$CODE" "$BODY"

# GET /subscriptions/export?format=opml → 200
RESP=$(auth_curl "$BASE" -X GET "${BASE}/subscriptions/export?format=opml")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /subscriptions/export?format=opml" 200 "$CODE" "$BODY"

# GET /subscriptions/export — missing format param → 400
RESP=$(auth_curl "$BASE" -X GET "${BASE}/subscriptions/export")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /subscriptions/export (no format → 400)" 400 "$CODE" "$BODY"

# POST /subscriptions/parse-opml — valid OPML → 200
OPML_BODY='<?xml version="1.0" encoding="UTF-8"?><opml version="2.0"><head><title>Test</title></head><body><outline type="rss" text="Test Feed" title="Test Feed" xmlUrl="https://example.com/feed.xml" htmlUrl="https://example.com"/></body></opml>'
RESP=$(auth_curl "$BASE" -X POST "${BASE}/subscriptions/parse-opml" \
  -H "Content-Type: text/xml" \
  --data-binary "$OPML_BODY")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /subscriptions/parse-opml (valid OPML)" 200 "$CODE" "$BODY"

# POST /subscriptions/parse-opml — empty body → 400
RESP=$(auth_curl "$BASE" -X POST "${BASE}/subscriptions/parse-opml" \
  -H "Content-Type: text/xml" \
  --data-binary "")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /subscriptions/parse-opml (empty body → 400)" 400 "$CODE" "$BODY"

# POST /subscriptions/parse-opml — invalid XML → 400
RESP=$(auth_curl "$BASE" -X POST "${BASE}/subscriptions/parse-opml" \
  -H "Content-Type: text/xml" \
  --data-binary "not xml at all!!!")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check_no_5xx "POST /subscriptions/parse-opml (invalid XML)" "$CODE"

# POST /subscriptions/import — OPML file via FormData
OPML_TMP=$(mktemp /tmp/test-crud1-opml-XXXXX.xml)
cat > "$OPML_TMP" <<'OPMLEOF'
<?xml version="1.0" encoding="UTF-8"?>
<opml version="2.0">
  <head><title>Import Test</title></head>
  <body>
    <outline type="rss" text="Import Test Feed" title="Import Test Feed"
      xmlUrl="https://example.com/import-test-crud1.xml"
      htmlUrl="https://example.com"/>
  </body>
</opml>
OPMLEOF
RESP=$(auth_curl "$BASE" -X POST "${BASE}/subscriptions/import" \
  -F "file=@${OPML_TMP}")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check_no_5xx "POST /subscriptions/import (OPML FormData)" "$CODE"
rm -f "$OPML_TMP"

# PATCH /subscriptions/batch — batch update view+category
RESP=$(auth_curl "$BASE" -X PATCH "${BASE}/subscriptions/batch" \
  -H "Content-Type: application/json" \
  -d "{\"feedIds\":[\"${SUB_FEED_ID:-nonexistent-id-00000}\"],\"view\":1,\"category\":\"BatchCat\"}")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check_no_5xx "PATCH /subscriptions/batch (with feedId)" "$CODE"

# PATCH /subscriptions/batch — empty feedIds → 200 (no-op)
RESP=$(auth_curl "$BASE" -X PATCH "${BASE}/subscriptions/batch" \
  -H "Content-Type: application/json" \
  -d '{"feedIds":[],"view":0}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "PATCH /subscriptions/batch (empty feedIds)" 200 "$CODE" "$BODY"

# ─────────────────────────────────────────────────────────────────────────────
# Categories (/categories)
# Actual routes: PATCH /, DELETE /
# (No GET / route in this module)
# ─────────────────────────────────────────────────────────────────────────────
echo ""
echo "--- Categories ---"
echo ""

# PATCH /categories — empty feedIdList → 200 (no-op)
RESP=$(auth_curl "$BASE" -X PATCH "${BASE}/categories" \
  -H "Content-Type: application/json" \
  -d '{"feedIdList":[],"category":"TestCat"}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "PATCH /categories (empty feedIdList)" 200 "$CODE" "$BODY"

# PATCH /categories — update category for subscribed feed
RESP=$(auth_curl "$BASE" -X PATCH "${BASE}/categories" \
  -H "Content-Type: application/json" \
  -d "{\"feedIdList\":[\"${SUB_FEED_ID:-nonexistent-id-00000}\"],\"category\":\"MyCRUDCat\"}")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check_no_5xx "PATCH /categories (with feedId)" "$CODE"

# PATCH /categories — missing feedIdList → 400
RESP=$(auth_curl "$BASE" -X PATCH "${BASE}/categories" \
  -H "Content-Type: application/json" \
  -d '{"category":"NeedsList"}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "PATCH /categories (missing feedIdList → 400)" 400 "$CODE" "$BODY"

# DELETE /categories — empty feedIdList, keep subs → 200 (no-op)
RESP=$(auth_curl "$BASE" -X DELETE "${BASE}/categories" \
  -H "Content-Type: application/json" \
  -d '{"feedIdList":[],"deleteSubscriptions":false}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "DELETE /categories (empty list, keep subs)" 200 "$CODE" "$BODY"

# DELETE /categories — clear category (null), keep subscription
RESP=$(auth_curl "$BASE" -X DELETE "${BASE}/categories" \
  -H "Content-Type: application/json" \
  -d "{\"feedIdList\":[\"${SUB_FEED_ID:-nonexistent-id-00000}\"],\"deleteSubscriptions\":false}")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check_no_5xx "DELETE /categories (clear category, keep subs)" "$CODE"

# DELETE /categories — missing required fields → 400
RESP=$(auth_curl "$BASE" -X DELETE "${BASE}/categories" \
  -H "Content-Type: application/json" \
  -d '{}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "DELETE /categories (missing fields → 400)" 400 "$CODE" "$BODY"

# DELETE /subscriptions — cleanup test subscription (always returns 200)
RESP=$(auth_curl "$BASE" -X DELETE "${BASE}/subscriptions" \
  -H "Content-Type: application/json" \
  -d "{\"feedIdList\":[\"${SUB_FEED_ID:-nonexistent-id-00000}\"]}")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "DELETE /subscriptions (cleanup by feedIdList)" 200 "$CODE" "$BODY"

# DELETE /subscriptions — missing feedIdList and listId → 400
RESP=$(auth_curl "$BASE" -X DELETE "${BASE}/subscriptions" \
  -H "Content-Type: application/json" \
  -d '{}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "DELETE /subscriptions (missing feedIdList → 400)" 400 "$CODE" "$BODY"

# ─────────────────────────────────────────────────────────────────────────────
# Lists (/lists)
# Actual routes: GET /:id, GET /, POST /, PATCH /, DELETE /,
#                POST /feeds, DELETE /feeds
# ─────────────────────────────────────────────────────────────────────────────
echo ""
echo "--- Lists ---"
echo ""

# GET /lists → 200 (own lists — empty for new user)
RESP=$(auth_curl "$BASE" -X GET "${BASE}/lists")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /lists" 200 "$CODE" "$BODY"

# GET /lists/:id — nonexistent → 404
RESP=$(auth_curl "$BASE" -X GET "${BASE}/lists/nonexistent-list-id-00000")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /lists/:id (nonexistent → 404)" 404 "$CODE" "$BODY"

# POST /lists — create list → 200
RESP=$(auth_curl "$BASE" -X POST "${BASE}/lists" \
  -H "Content-Type: application/json" \
  -d '{"title":"Test List CRUD1","description":"Integration test list","view":0,"fee":0}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /lists (create)" 200 "$CODE" "$BODY"

# Capture listId for subsequent tests
LIST_ID=$(echo "$BODY" | python3 -c "
import sys, json
try:
    d = json.load(sys.stdin)
    print(d.get('data', {}).get('id', '') or '')
except Exception:
    print('')
" 2>/dev/null || echo "")
echo "  INFO  Captured listId: ${LIST_ID:-<not captured>}"

# POST /lists — missing required fields (view, fee) → 400
RESP=$(auth_curl "$BASE" -X POST "${BASE}/lists" \
  -H "Content-Type: application/json" \
  -d '{"title":"Only Title"}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /lists (missing view+fee → 400)" 400 "$CODE" "$BODY"

# GET /lists/:id — by captured ID
if [ -n "${LIST_ID:-}" ]; then
  RESP=$(auth_curl "$BASE" -X GET "${BASE}/lists/${LIST_ID}")
  CODE=$(echo "$RESP" | tail -1)
  BODY=$(echo "$RESP" | sed '$d')
  check "GET /lists/:id (existing)" 200 "$CODE" "$BODY"
else
  echo "  SKIP GET /lists/:id (no listId captured)"
  SKIP=$((SKIP + 1))
fi

# PATCH /lists — update title and fee
if [ -n "${LIST_ID:-}" ]; then
  RESP=$(auth_curl "$BASE" -X PATCH "${BASE}/lists" \
    -H "Content-Type: application/json" \
    -d "{\"listId\":\"${LIST_ID}\",\"title\":\"Updated List CRUD1\",\"fee\":5}")
  CODE=$(echo "$RESP" | tail -1)
  BODY=$(echo "$RESP" | sed '$d')
  check "PATCH /lists (update title+fee)" 200 "$CODE" "$BODY"
else
  echo "  SKIP PATCH /lists (no listId captured)"
  SKIP=$((SKIP + 1))
fi

# PATCH /lists — nonexistent list → 404
RESP=$(auth_curl "$BASE" -X PATCH "${BASE}/lists" \
  -H "Content-Type: application/json" \
  -d '{"listId":"nonexistent-list-id-00000","title":"Ghost"}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "PATCH /lists (nonexistent → 404)" 404 "$CODE" "$BODY"

# PATCH /lists — missing listId → 400
RESP=$(auth_curl "$BASE" -X PATCH "${BASE}/lists" \
  -H "Content-Type: application/json" \
  -d '{"title":"No ListId"}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "PATCH /lists (missing listId → 400)" 400 "$CODE" "$BODY"

# POST /lists/feeds — add feed to list (feedId need not exist in feeds table)
if [ -n "${LIST_ID:-}" ]; then
  RESP=$(auth_curl "$BASE" -X POST "${BASE}/lists/feeds" \
    -H "Content-Type: application/json" \
    -d "{\"listId\":\"${LIST_ID}\",\"feedId\":\"test-feed-for-list-crud1\"}")
  CODE=$(echo "$RESP" | tail -1)
  BODY=$(echo "$RESP" | sed '$d')
  check "POST /lists/feeds (add feed)" 200 "$CODE" "$BODY"
else
  echo "  SKIP POST /lists/feeds (no listId captured)"
  SKIP=$((SKIP + 1))
fi

# POST /lists/feeds — nonexistent list → 404
RESP=$(auth_curl "$BASE" -X POST "${BASE}/lists/feeds" \
  -H "Content-Type: application/json" \
  -d '{"listId":"nonexistent-list-id-00000","feedId":"any-feed-id"}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /lists/feeds (nonexistent list → 404)" 404 "$CODE" "$BODY"

# POST /lists/feeds — missing feedId/feedIds → 400
if [ -n "${LIST_ID:-}" ]; then
  RESP=$(auth_curl "$BASE" -X POST "${BASE}/lists/feeds" \
    -H "Content-Type: application/json" \
    -d "{\"listId\":\"${LIST_ID}\"}")
  CODE=$(echo "$RESP" | tail -1)
  BODY=$(echo "$RESP" | sed '$d')
  check "POST /lists/feeds (missing feedId → 400)" 400 "$CODE" "$BODY"
else
  echo "  SKIP POST /lists/feeds missing feedId (no listId captured)"
  SKIP=$((SKIP + 1))
fi

# DELETE /lists/feeds — remove feed from list
if [ -n "${LIST_ID:-}" ]; then
  RESP=$(auth_curl "$BASE" -X DELETE "${BASE}/lists/feeds" \
    -H "Content-Type: application/json" \
    -d "{\"listId\":\"${LIST_ID}\",\"feedId\":\"test-feed-for-list-crud1\"}")
  CODE=$(echo "$RESP" | tail -1)
  BODY=$(echo "$RESP" | sed '$d')
  check "DELETE /lists/feeds (remove feed)" 200 "$CODE" "$BODY"
else
  echo "  SKIP DELETE /lists/feeds (no listId captured)"
  SKIP=$((SKIP + 1))
fi

# DELETE /lists/feeds — nonexistent list → 404
RESP=$(auth_curl "$BASE" -X DELETE "${BASE}/lists/feeds" \
  -H "Content-Type: application/json" \
  -d '{"listId":"nonexistent-list-id-00000","feedId":"any-feed-id"}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "DELETE /lists/feeds (nonexistent list → 404)" 404 "$CODE" "$BODY"

# DELETE /lists — delete list
if [ -n "${LIST_ID:-}" ]; then
  RESP=$(auth_curl "$BASE" -X DELETE "${BASE}/lists" \
    -H "Content-Type: application/json" \
    -d "{\"listId\":\"${LIST_ID}\"}")
  CODE=$(echo "$RESP" | tail -1)
  BODY=$(echo "$RESP" | sed '$d')
  check "DELETE /lists (delete)" 200 "$CODE" "$BODY"
else
  echo "  SKIP DELETE /lists (no listId captured)"
  SKIP=$((SKIP + 1))
fi

# DELETE /lists — nonexistent list → 404
RESP=$(auth_curl "$BASE" -X DELETE "${BASE}/lists" \
  -H "Content-Type: application/json" \
  -d '{"listId":"nonexistent-list-id-00000"}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "DELETE /lists (nonexistent → 404)" 404 "$CODE" "$BODY"

# DELETE /lists — missing listId → 400
RESP=$(auth_curl "$BASE" -X DELETE "${BASE}/lists" \
  -H "Content-Type: application/json" \
  -d '{}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "DELETE /lists (missing listId → 400)" 400 "$CODE" "$BODY"

print_summary
