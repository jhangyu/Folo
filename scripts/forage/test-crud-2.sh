#!/usr/bin/env bash
# Test authenticated CRUD: entries, reads, collections, actions, inboxes, profiles, settings, upload, messaging
set -euo pipefail
source "$(dirname "$0")/test-lib.sh"

BASE="${1:-http://localhost:3000}"
require_server "$BASE"

echo "=== CRUD Tests Part 2 — Entries, Reads, Collections, Actions, Inboxes, Profiles, Settings, Upload, Messaging ==="
echo ""

# ─── Setup ────────────────────────────────────────────────────────────────────
auth_setup "$BASE"

# Create minimal 1×1 white PNG for upload tests
# PNG sig (8) + IHDR (25) + IDAT (24) + IEND (12) = 69 bytes
TINY_PNG=$(mktemp /tmp/test-avatar-XXXXX.png)
printf '\x89\x50\x4e\x47\x0d\x0a\x1a\x0a\x00\x00\x00\x0d\x49\x48\x44\x52\x00\x00\x00\x01\x00\x00\x00\x01\x08\x02\x00\x00\x00\x90\x77\x53\xde\x00\x00\x00\x0c\x49\x44\x41\x54\x08\xd7\x63\xf8\xcf\xc0\x00\x00\x00\x02\x00\x01\xe2\x21\xbc\x33\x00\x00\x00\x00\x49\x45\x4e\x44\xae\x42\x60\x82' > "$TINY_PNG"

trap 'rm -f "${TINY_PNG:-}"; auth_cleanup' EXIT

# Capture current user ID for profile tests (reuse already-authenticated session)
SESSION_RESP=$(auth_curl "$BASE" "${BASE}/better-auth/get-session")
SESSION_BODY=$(echo "$SESSION_RESP" | sed '$d')
USER_ID=$(echo "$SESSION_BODY" | python3 -c \
  "import sys,json; d=json.load(sys.stdin); print(d.get('user',{}).get('id',''))" \
  2>/dev/null || echo "")

# ─── 1. Entries ───────────────────────────────────────────────────────────────
echo "--- Entries ---"

# POST / — timeline: no subscriptions → empty data array
RESP=$(auth_curl "$BASE" -X POST "${BASE}/entries" \
  -H "Content-Type: application/json" \
  -d '{"feedId":"nonexistent-feed-id-00000000","limit":5}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /entries (timeline)" 200 "$CODE" "$BODY"

# POST /stream — stream content for nonexistent id list (NDJSON response)
# Empty array causes Drizzle inArray to throw; use a nonexistent id instead
RESP=$(auth_curl "$BASE" -X POST "${BASE}/entries/stream" \
  -H "Content-Type: application/json" \
  -d '{"ids":["nonexistent-entry-id-000"]}')
CODE=$(echo "$RESP" | tail -1)
check_no_5xx "POST /entries/stream (nonexistent id)" "$CODE"

# POST /stream — empty ids array → empty NDJSON stream (not 500)
RESP=$(auth_curl "$BASE" -X POST "${BASE}/entries/stream" \
  -H "Content-Type: application/json" \
  -d '{"ids":[]}')
CODE=$(echo "$RESP" | tail -1)
check_no_5xx "POST /entries/stream (empty ids)" "$CODE"

# GET /readability — nonexistent entry → 404
RESP=$(auth_curl "$BASE" "${BASE}/entries/readability?id=nonexistent-entry-id-000")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /entries/readability (not found → 404)" 404 "$CODE" "$BODY"

# GET /check-new — insertedAfter=0 always returns a valid response
RESP=$(auth_curl "$BASE" "${BASE}/entries/check-new?insertedAfter=0")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /entries/check-new" 200 "$CODE" "$BODY"

# POST /tags/query — empty tag arrays → fast-path returns code 0, data []
RESP=$(auth_curl "$BASE" -X POST "${BASE}/entries/tags/query" \
  -H "Content-Type: application/json" \
  -d '{"tags":{"schemaOrgCategories":[],"mediaTopics":[]},"limit":5}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /entries/tags/query (empty tags)" 200 "$CODE" "$BODY"

# GET /read-histories/:id — nonexistent entry → code 0, empty history
RESP=$(auth_curl "$BASE" "${BASE}/entries/read-histories/nonexistent-entry-id-000")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /entries/read-histories/:id (empty)" 200 "$CODE" "$BODY"

# GET /transcription — stub always returns code 0, data null (url param required)
RESP=$(auth_curl "$BASE" "${BASE}/entries/transcription?url=https://example.com/audio.mp3")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /entries/transcription" 200 "$CODE" "$BODY"

# POST /preview — nonexistent id → code 0, data null (public, no auth required)
RESP=$(auth_curl "$BASE" -X POST "${BASE}/entries/preview" \
  -H "Content-Type: application/json" \
  -d '{"id":"nonexistent-entry-id-000"}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /entries/preview (not found)" 200 "$CODE" "$BODY"

# GET / — fetch single entry by ?id= (missing id → 400)
RESP=$(auth_curl "$BASE" "${BASE}/entries")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /entries (missing id → 400)" 400 "$CODE" "$BODY"

# GET / — fetch single entry by ?id= (nonexistent id → code 0, data null)
RESP=$(auth_curl "$BASE" "${BASE}/entries?id=nonexistent-entry-id-000")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /entries (nonexistent id → null)" 200 "$CODE" "$BODY"

# GET /inbox — get inbox entry by ?id= (missing id → 400)
RESP=$(auth_curl "$BASE" "${BASE}/entries/inbox")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /entries/inbox (missing id → 400)" 400 "$CODE" "$BODY"

# GET /inbox — nonexistent inbox entry → code 0, data null
RESP=$(auth_curl "$BASE" "${BASE}/entries/inbox?id=nonexistent-entry-id-000")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /entries/inbox (nonexistent → null)" 200 "$CODE" "$BODY"

# POST /inbox — list inbox entries (missing inboxId → 400)
RESP=$(auth_curl "$BASE" -X POST "${BASE}/entries/inbox" \
  -H "Content-Type: application/json" \
  -d '{}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /entries/inbox (missing inboxId → 400)" 400 "$CODE" "$BODY"

# POST /inbox — nonexistent inboxId → code 0, data [] (empty, no inbox found)
RESP=$(auth_curl "$BASE" -X POST "${BASE}/entries/inbox" \
  -H "Content-Type: application/json" \
  -d '{"inboxId":"nonexistent-inbox-id-000","limit":5}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /entries/inbox (nonexistent inboxId → empty)" 200 "$CODE" "$BODY"

# DELETE /inbox — missing entryId → 400
RESP=$(auth_curl "$BASE" -X DELETE "${BASE}/entries/inbox" \
  -H "Content-Type: application/json" \
  -d '{}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "DELETE /entries/inbox (missing entryId → 400)" 400 "$CODE" "$BODY"

# DELETE /inbox — nonexistent entryId → code 0, data {} (idempotent)
RESP=$(auth_curl "$BASE" -X DELETE "${BASE}/entries/inbox" \
  -H "Content-Type: application/json" \
  -d '{"entryId":"nonexistent-entry-id-000"}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "DELETE /entries/inbox (nonexistent, idempotent)" 200 "$CODE" "$BODY"

# ─── 2. Reads ─────────────────────────────────────────────────────────────────
echo ""
echo "--- Reads ---"

# GET / — unread count map (new test user has no subscriptions → empty map)
RESP=$(auth_curl "$BASE" "${BASE}/reads")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /reads" 200 "$CODE" "$BODY"

# POST / — mark as read (empty entryIds → fast return code 0)
RESP=$(auth_curl "$BASE" -X POST "${BASE}/reads" \
  -H "Content-Type: application/json" \
  -d '{"entryIds":[]}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /reads (empty list)" 200 "$CODE" "$BODY"

# DELETE / — mark as unread (nonexistent entryId, idempotent delete)
RESP=$(auth_curl "$BASE" -X DELETE "${BASE}/reads" \
  -H "Content-Type: application/json" \
  -d '{"entryId":"nonexistent-entry-id-000"}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "DELETE /reads (nonexistent, idempotent)" 200 "$CODE" "$BODY"

# POST /all — mark all read for view=0 (no subscriptions → empty read map)
RESP=$(auth_curl "$BASE" -X POST "${BASE}/reads/all" \
  -H "Content-Type: application/json" \
  -d '{"view":0}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /reads/all" 200 "$CODE" "$BODY"

# GET /total-count — dock badge total unread count (new user has no subscriptions → 0)
RESP=$(auth_curl "$BASE" "${BASE}/reads/total-count")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /reads/total-count" 200 "$CODE" "$BODY"

# ─── 3. Collections ───────────────────────────────────────────────────────────
echo ""
echo "--- Collections ---"

# GET / — check if entry is collected (nonexistent → false)
RESP=$(auth_curl "$BASE" "${BASE}/collections?entryId=nonexistent-entry-id-000")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /collections (not collected → false)" 200 "$CODE" "$BODY"

# POST / — add to collection (nonexistent entryId → 404 via FK catch)
RESP=$(auth_curl "$BASE" -X POST "${BASE}/collections" \
  -H "Content-Type: application/json" \
  -d '{"entryId":"nonexistent-entry-id-000","view":0}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /collections (nonexistent entry → 404)" 404 "$CODE" "$BODY"

# DELETE / — remove from collection (idempotent → always code 0)
RESP=$(auth_curl "$BASE" -X DELETE "${BASE}/collections" \
  -H "Content-Type: application/json" \
  -d '{"entryId":"nonexistent-entry-id-000"}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "DELETE /collections (idempotent)" 200 "$CODE" "$BODY"

# ─── 4. Actions ───────────────────────────────────────────────────────────────
echo ""
echo "--- Actions ---"

# GET / — list automation rules (new user → empty rules array)
RESP=$(auth_curl "$BASE" "${BASE}/actions")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /actions" 200 "$CODE" "$BODY"

# PUT / — full replace: insert one test rule
RESP=$(auth_curl "$BASE" -X PUT "${BASE}/actions" \
  -H "Content-Type: application/json" \
  -d '{"rules":[{"name":"test-rule","conditions":[],"result":{"disabled":false}}]}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "PUT /actions (upsert rules)" 200 "$CODE" "$BODY"

# PUT / — full replace: clear all rules back to empty
RESP=$(auth_curl "$BASE" -X PUT "${BASE}/actions" \
  -H "Content-Type: application/json" \
  -d '{"rules":[]}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "PUT /actions (clear rules)" 200 "$CODE" "$BODY"

# ─── 5. Inboxes ───────────────────────────────────────────────────────────────
echo ""
echo "--- Inboxes ---"

INBOX_HANDLE="ti-$(date +%s)-$$"
INBOX_SECRET=""

# POST / — create inbox (handle must be globally unique)
RESP=$(auth_curl "$BASE" -X POST "${BASE}/inboxes" \
  -H "Content-Type: application/json" \
  -d "{\"handle\":\"${INBOX_HANDLE}\",\"title\":\"Test Inbox\"}")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /inboxes (create)" 200 "$CODE" "$BODY"

# Extract the server-generated secret (returned once on creation)
INBOX_SECRET=$(echo "$BODY" | python3 -c \
  "import sys,json; d=json.load(sys.stdin); print(d.get('data',{}).get('secret',''))" \
  2>/dev/null || echo "")

# GET /list — list all inboxes for authenticated user
RESP=$(auth_curl "$BASE" "${BASE}/inboxes/list")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /inboxes/list" 200 "$CODE" "$BODY"

# GET / — fetch single inbox by handle
RESP=$(auth_curl "$BASE" "${BASE}/inboxes?handle=${INBOX_HANDLE}")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /inboxes?handle (found)" 200 "$CODE" "$BODY"

# PUT / — update inbox title
RESP=$(auth_curl "$BASE" -X PUT "${BASE}/inboxes" \
  -H "Content-Type: application/json" \
  -d "{\"handle\":\"${INBOX_HANDLE}\",\"title\":\"Updated Inbox\"}")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "PUT /inboxes (update title)" 200 "$CODE" "$BODY"

# POST /email — receive inbound email (x-inbox-secret auth, no session cookie)
MSG_ID="msg-$(date +%s)-$$@test.local"
MSG_DATE=$(date -u +%Y-%m-%dT%H:%M:%SZ)
if [ -n "${INBOX_SECRET:-}" ]; then
  RESP=$(curl -s -w "\n%{http_code}" --max-time 15 \
    -X POST "${BASE}/inboxes/email" \
    -H "Content-Type: application/json" \
    -H "x-inbox-secret: ${INBOX_SECRET}" \
    -d "{\"from\":{\"name\":\"Tester\",\"address\":\"tester@example.com\"},\"to\":{\"address\":\"${INBOX_HANDLE}@example.com\"},\"subject\":\"Integration Test\",\"messageId\":\"${MSG_ID}\",\"date\":\"${MSG_DATE}\",\"html\":\"<p>hello</p>\"}" \
    2>/dev/null)
  CODE=$(echo "$RESP" | tail -1)
  BODY=$(echo "$RESP" | sed '$d')
  check "POST /inboxes/email" 200 "$CODE" "$BODY"
else
  echo -e "  ${YELLOW}SKIP${NC} POST /inboxes/email — inbox creation may have failed (no secret captured)"
  SKIP=$((SKIP + 1))
fi

# POST /webhook — receive generic webhook payload (x-inbox-secret auth)
WEBHOOK_GUID="wh-$(date +%s)-$$"
WEBHOOK_DATE=$(date -u +%Y-%m-%dT%H:%M:%SZ)
if [ -n "${INBOX_SECRET:-}" ]; then
  RESP=$(curl -s -w "\n%{http_code}" --max-time 15 \
    -X POST "${BASE}/inboxes/webhook" \
    -H "Content-Type: application/json" \
    -H "x-inbox-secret: ${INBOX_SECRET}" \
    -d "{\"guid\":\"${WEBHOOK_GUID}\",\"publishedAt\":\"${WEBHOOK_DATE}\",\"title\":\"Webhook Test\",\"content\":\"<p>webhook content</p>\"}" \
    2>/dev/null)
  CODE=$(echo "$RESP" | tail -1)
  BODY=$(echo "$RESP" | sed '$d')
  check "POST /inboxes/webhook" 200 "$CODE" "$BODY"
else
  echo -e "  ${YELLOW}SKIP${NC} POST /inboxes/webhook — inbox creation may have failed (no secret captured)"
  SKIP=$((SKIP + 1))
fi

# DELETE / — delete inbox (cleanup created resource)
RESP=$(auth_curl "$BASE" -X DELETE "${BASE}/inboxes" \
  -H "Content-Type: application/json" \
  -d "{\"handle\":\"${INBOX_HANDLE}\"}")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "DELETE /inboxes (cleanup)" 200 "$CODE" "$BODY"

# ─── 6. Profiles ──────────────────────────────────────────────────────────────
echo ""
echo "--- Profiles ---"

# GET /:id — fetch own profile by user ID from session
if [ -n "${USER_ID:-}" ]; then
  RESP=$(auth_curl "$BASE" "${BASE}/profiles/${USER_ID}")
  CODE=$(echo "$RESP" | tail -1)
  BODY=$(echo "$RESP" | sed '$d')
  check "GET /profiles/:id (own profile)" 200 "$CODE" "$BODY"
else
  # Fallback: nonexistent ID → 404 (still no 5xx)
  RESP=$(auth_curl "$BASE" "${BASE}/profiles/nonexistent-user-id-000")
  CODE=$(echo "$RESP" | tail -1)
  check_no_5xx "GET /profiles/:id (unknown id)" "$CODE"
fi

# POST /batch — batch profile lookup by IDs
BATCH_ID="${USER_ID:-nonexistent-user-id-000}"
RESP=$(auth_curl "$BASE" -X POST "${BASE}/profiles/batch" \
  -H "Content-Type: application/json" \
  -d "{\"ids\":[\"${BATCH_ID}\"]}")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /profiles/batch" 200 "$CODE" "$BODY"

# ─── 7. Settings ──────────────────────────────────────────────────────────────
echo ""
echo "--- Settings ---"

# GET / — fetch all settings (new user → empty objects per tab)
RESP=$(auth_curl "$BASE" "${BASE}/settings")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /settings" 200 "$CODE" "$BODY"

# PATCH / — update appearance tab settings
RESP=$(auth_curl "$BASE" -X PATCH "${BASE}/settings" \
  -H "Content-Type: application/json" \
  -d '{"tab":"appearance","payload":{"theme":"dark","fontSize":"medium"}}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "PATCH /settings (appearance)" 200 "$CODE" "$BODY"

# ─── 8. Upload ────────────────────────────────────────────────────────────────
echo ""
echo "--- Upload ---"

# POST /avatar — upload avatar (multipart/form-data, field "file", image/png)
RESP=$(auth_curl "$BASE" -X POST "${BASE}/upload/avatar" \
  -F "file=@${TINY_PNG};type=image/png")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /upload/avatar" 200 "$CODE" "$BODY"

# POST /chat-attachment — upload image as chat attachment (same tiny PNG)
RESP=$(auth_curl "$BASE" -X POST "${BASE}/upload/chat-attachment" \
  -F "file=@${TINY_PNG};type=image/png")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /upload/chat-attachment" 200 "$CODE" "$BODY"

# ─── 9. Messaging ─────────────────────────────────────────────────────────────
echo ""
echo "--- Messaging ---"

PUSH_TOKEN="test-push-token-$(date +%s)-$$"

# POST /token — register a push notification token
RESP=$(auth_curl "$BASE" -X POST "${BASE}/messaging/token" \
  -H "Content-Type: application/json" \
  -d "{\"token\":\"${PUSH_TOKEN}\",\"channel\":\"web\"}")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /messaging/token (register)" 200 "$CODE" "$BODY"

# GET /tokens — list all registered push tokens for user
RESP=$(auth_curl "$BASE" "${BASE}/messaging/tokens")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /messaging/tokens" 200 "$CODE" "$BODY"

# POST /test — send test push notification (stub, always returns sent: true)
RESP=$(auth_curl "$BASE" -X POST "${BASE}/messaging/test" \
  -H "Content-Type: application/json" \
  -d '{"channel":"web"}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /messaging/test" 200 "$CODE" "$BODY"

# ─── Summary ──────────────────────────────────────────────────────────────────
print_summary
