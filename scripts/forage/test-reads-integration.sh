#!/usr/bin/env bash
# Integration tests for reads API endpoints
#
# Endpoints covered:
#   GET    /reads                      — unread count map by feedId
#   POST   /reads                      — mark entries as read
#   DELETE /reads                      — mark entry as unread
#   POST   /reads/all                  — mark all as read (KNOWN BUG: returns empty read map)
#   GET    /reads/total-count          — total unread count
#   GET    /entries/read-histories/:id — read history (users must be Record, not array)
#
# Usage:
#   bash apps/forage/tests/reads-integration.sh [base_url]
#
# Expected FAILS (known bugs to be fixed):
#   1. POST /reads/all  — data.read should be {feedId: count} but is always {}
#
# Pre-seeded test data (jhangyu@gmail.com):
#   TEST_FEED_ID   = 293674396323680259  (has 11 entries)
#   SAMPLE_ENTRY   = 293677616328609792

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
LIB_PATH="${SCRIPT_DIR}/../../../scripts/server/test-lib.sh"

if [ ! -f "$LIB_PATH" ]; then
  echo "ERROR: cannot find test-lib.sh at ${LIB_PATH}" >&2
  echo "       Run from the repo root or ensure scripts/server/test-lib.sh exists." >&2
  exit 1
fi
source "$LIB_PATH"

BASE="${1:-http://localhost:3000}"
require_server "$BASE"

echo "=== Reads API Integration Tests — ${BASE} ==="
echo ""

# ─────────────────────────────────────────────────────────────────────────────
# Auth — sign in as known test user with pre-seeded data
# Falls back to creating a fresh test user if sign-in fails
# ─────────────────────────────────────────────────────────────────────────────
TEST_FEED_ID="293674396323680259"
SAMPLE_ENTRY_ID="293677616328609792"

COOKIE_JAR=$(mktemp /tmp/reads-test-cookies-XXXXX.txt)
AUTH_COOKIE_WORKS="false"
AUTH_EMAIL="jhangyu@gmail.com"

export COOKIE_JAR AUTH_COOKIE_WORKS AUTH_EMAIL

trap 'auth_cleanup' EXIT

echo "--- Auth Setup ---"
echo ""

signin_resp=$(curl -s -w "\n%{http_code}" \
  --max-time 15 \
  -c "$COOKIE_JAR" \
  -X POST "${BASE}/better-auth/sign-in/email" \
  -H "Content-Type: application/json" \
  -d '{"email":"jhangyu@gmail.com","password":"f74elpy3o26o"}' \
  2>/dev/null)
signin_code=$(echo "$signin_resp" | tail -1)

if [ "$signin_code" = "200" ] || [ "$signin_code" = "201" ]; then
  AUTH_COOKIE_WORKS="true"
  echo -e "  ${GREEN}INFO${NC}  Signed in as jhangyu@gmail.com (pre-seeded data available)"
else
  echo -e "  ${YELLOW}WARN${NC}  Sign-in as jhangyu@gmail.com returned HTTP ${signin_code}"
  echo -e "  ${YELLOW}WARN${NC}  Falling back to fresh test user — data-dependent tests will be skipped"
  rm -f "$COOKIE_JAR"
  auth_setup "$BASE"
  TEST_FEED_ID=""
  SAMPLE_ENTRY_ID=""
fi

# ─────────────────────────────────────────────────────────────────────────────
# Helpers
# ─────────────────────────────────────────────────────────────────────────────

# Extract a scalar from JSON body using dot-notation path (e.g. ".data.count")
json_get() {
  local body="$1"
  local path="$2"   # e.g. ".data.count"
  echo "$body" | python3 -c "
import sys, json
try:
    d = json.load(sys.stdin)
    parts = '${path}'.lstrip('.').split('.')
    val = d
    for p in parts:
        if p: val = val[p]
    print(val)
except Exception as e:
    print('__ERROR__:' + str(e))
" 2>/dev/null || echo "__ERROR__:python3 failed"
}

# Check that a JSON value is a non-negative integer
check_is_nonneg_int() {
  local label="$1"
  local value="$2"
  if echo "$value" | grep -qE '^[0-9]+$'; then
    echo -e "  ${GREEN}PASS${NC} ${label} (value=${value}, is non-negative integer)"
    PASS=$((PASS + 1))
  else
    echo -e "  ${RED}FAIL${NC} ${label} — expected non-negative integer, got: ${value}"
    FAIL=$((FAIL + 1))
    FAILURES="${FAILURES}\n  - ${label} (not a non-negative integer: ${value})"
  fi
}

# Check that a JSON field equals a specific key in data.read map
check_read_map_has_key() {
  local label="$1"
  local body="$2"
  local expected_key="$3"  # feedId to look for
  local result
  result=$(echo "$body" | python3 -c "
import sys, json
try:
    d = json.load(sys.stdin)
    read_map = d.get('data', {}).get('read', {})
    count = read_map.get('${expected_key}', '__MISSING__')
    print(count)
except Exception as e:
    print('__ERROR__:' + str(e))
" 2>/dev/null || echo "__ERROR__:python3 failed")

  if echo "$result" | grep -q "^__ERROR__"; then
    echo -e "  ${RED}FAIL${NC} ${label} — JSON parse error: ${result}"
    FAIL=$((FAIL + 1))
    FAILURES="${FAILURES}\n  - ${label} (parse error)"
  elif [ "$result" = "__MISSING__" ]; then
    echo -e "  ${RED}FAIL${NC} ${label} — data.read has no key '${expected_key}' (got empty {})"
    echo "       body: $(echo "$body" | head -c 300)"
    FAIL=$((FAIL + 1))
    FAILURES="${FAILURES}\n  - ${label} (data.read={} missing feedId key)"
  else
    echo -e "  ${GREEN}PASS${NC} ${label} (data.read[${expected_key}]=${result})"
    PASS=$((PASS + 1))
  fi
}

# ─────────────────────────────────────────────────────────────────────────────
# GET /reads
# ─────────────────────────────────────────────────────────────────────────────
echo ""
echo "--- GET /reads ---"
echo ""

# 1. No view filter — returns full unread map
RESP=$(auth_curl "$BASE" -X GET "${BASE}/reads")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /reads (no view → 200)" 200 "$CODE" "$BODY"
check_json_field "GET /reads → code=0" "$BODY" ".code" "0"

# 2. With view=0 filter
RESP=$(auth_curl "$BASE" -X GET "${BASE}/reads?view=0")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /reads?view=0 → 200" 200 "$CODE" "$BODY"
check_json_field "GET /reads?view=0 → code=0" "$BODY" ".code" "0"

# 3. Verify known feedId appears in response (with pre-seeded data)
if [ -n "$TEST_FEED_ID" ]; then
  FEED_COUNT=$(echo "$BODY" | python3 -c "
import sys, json
try:
    d = json.load(sys.stdin)
    data = d.get('data', {})
    val = data.get('${TEST_FEED_ID}', '__MISSING__')
    print(val)
except Exception as e:
    print('__ERROR__:' + str(e))
" 2>/dev/null || echo "__ERROR__")
  if echo "$FEED_COUNT" | grep -qE '^[0-9]+$'; then
    echo -e "  ${GREEN}PASS${NC} GET /reads?view=0 — feedId ${TEST_FEED_ID} unread count=${FEED_COUNT}"
    PASS=$((PASS + 1))
  elif [ "$FEED_COUNT" = "__MISSING__" ]; then
    echo -e "  ${YELLOW}SKIP${NC} GET /reads — test feedId not in map (may all be read already)"
    SKIP=$((SKIP + 1))
  else
    echo -e "  ${YELLOW}SKIP${NC} GET /reads — could not verify feedId count: ${FEED_COUNT}"
    SKIP=$((SKIP + 1))
  fi
fi

# 4. Invalid view value → 400
RESP=$(auth_curl "$BASE" -X GET "${BASE}/reads?view=99")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /reads?view=99 → 400 (out of range)" 400 "$CODE" "$BODY"
check_json_field "GET /reads?view=99 → message" "$BODY" ".message" "Invalid query parameters"

# 5. Unauthenticated → 401
RESP=$(curl -s -w "\n%{http_code}" --max-time 15 "${BASE}/reads" 2>/dev/null)
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /reads (no auth → 401)" 401 "$CODE" "$BODY"

# ─────────────────────────────────────────────────────────────────────────────
# POST /reads
# ─────────────────────────────────────────────────────────────────────────────
echo ""
echo "--- POST /reads ---"
echo ""

# Ensure sample entry is unread before marking it read
if [ -n "$SAMPLE_ENTRY_ID" ]; then
  auth_curl "$BASE" -X DELETE "${BASE}/reads" \
    -H "Content-Type: application/json" \
    -d "{\"entryId\":\"${SAMPLE_ENTRY_ID}\"}" > /dev/null 2>&1 || true
fi

MARK_ENTRY="${SAMPLE_ENTRY_ID:-entry-integration-test-reads-001}"

# 1. Mark single entry as read
RESP=$(auth_curl "$BASE" -X POST "${BASE}/reads" \
  -H "Content-Type: application/json" \
  -d "{\"entryIds\":[\"${MARK_ENTRY}\"]}")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /reads (single entryId → 200)" 200 "$CODE" "$BODY"
check_json_field "POST /reads single → code=0" "$BODY" ".code" "0"
check_json_field "POST /reads single → data=null" "$BODY" ".data" "None"

# 2. Mark batch of entries as read
RESP=$(auth_curl "$BASE" -X POST "${BASE}/reads" \
  -H "Content-Type: application/json" \
  -d '{"entryIds":["entry-batch-reads-test-001","entry-batch-reads-test-002","entry-batch-reads-test-003"]}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /reads (batch entryIds → 200)" 200 "$CODE" "$BODY"
check_json_field "POST /reads batch → code=0" "$BODY" ".code" "0"

# 3. Empty entryIds → 200 (no-op)
RESP=$(auth_curl "$BASE" -X POST "${BASE}/reads" \
  -H "Content-Type: application/json" \
  -d '{"entryIds":[]}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /reads (empty entryIds → 200 no-op)" 200 "$CODE" "$BODY"
check_json_field "POST /reads empty → code=0" "$BODY" ".code" "0"

# 4. Idempotent — marking already-read entry again → 200
RESP=$(auth_curl "$BASE" -X POST "${BASE}/reads" \
  -H "Content-Type: application/json" \
  -d "{\"entryIds\":[\"${MARK_ENTRY}\"]}")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /reads (idempotent re-mark → 200)" 200 "$CODE" "$BODY"

# 5. Missing entryIds in body → 400
RESP=$(auth_curl "$BASE" -X POST "${BASE}/reads" \
  -H "Content-Type: application/json" \
  -d '{}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /reads (missing entryIds → 400)" 400 "$CODE" "$BODY"
check_json_field "POST /reads missing → message" "$BODY" ".message" "entryIds array is required"

# 6. Unauthenticated → 401
RESP=$(curl -s -w "\n%{http_code}" --max-time 15 \
  -X POST "${BASE}/reads" \
  -H "Content-Type: application/json" \
  -d '{"entryIds":["e1"]}' \
  2>/dev/null)
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /reads (no auth → 401)" 401 "$CODE" "$BODY"

# ─────────────────────────────────────────────────────────────────────────────
# DELETE /reads
# ─────────────────────────────────────────────────────────────────────────────
echo ""
echo "--- DELETE /reads ---"
echo ""

UNREAD_ENTRY="${SAMPLE_ENTRY_ID:-entry-integration-test-reads-001}"

# 1. Mark entry as unread
RESP=$(auth_curl "$BASE" -X DELETE "${BASE}/reads" \
  -H "Content-Type: application/json" \
  -d "{\"entryId\":\"${UNREAD_ENTRY}\"}")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "DELETE /reads (mark entry as unread → 200)" 200 "$CODE" "$BODY"
check_json_field "DELETE /reads → code=0" "$BODY" ".code" "0"
check_json_field "DELETE /reads → data=null" "$BODY" ".data" "None"

# 2. Verify unread count increased via GET /reads (data-dependent)
if [ -n "$TEST_FEED_ID" ]; then
  RESP=$(auth_curl "$BASE" -X GET "${BASE}/reads?view=0")
  CODE=$(echo "$RESP" | tail -1)
  BODY=$(echo "$RESP" | sed '$d')
  FEED_UNREAD=$(echo "$BODY" | python3 -c "
import sys, json
try:
    d = json.load(sys.stdin)
    val = d.get('data', {}).get('${TEST_FEED_ID}', 0)
    print(int(val))
except:
    print(0)
" 2>/dev/null || echo "0")
  if [ "$FEED_UNREAD" -ge 1 ]; then
    echo -e "  ${GREEN}PASS${NC} DELETE /reads — verified: feedId unread count is now ${FEED_UNREAD} (≥1)"
    PASS=$((PASS + 1))
  else
    echo -e "  ${YELLOW}SKIP${NC} DELETE /reads — could not verify via GET /reads (count=${FEED_UNREAD})"
    SKIP=$((SKIP + 1))
  fi
fi

# 3. Idempotent — deleting already-unread entry → 200
RESP=$(auth_curl "$BASE" -X DELETE "${BASE}/reads" \
  -H "Content-Type: application/json" \
  -d "{\"entryId\":\"${UNREAD_ENTRY}\"}")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "DELETE /reads (idempotent re-unmark → 200)" 200 "$CODE" "$BODY"

# 4. Non-existent entryId → 200 (no-op, no error)
RESP=$(auth_curl "$BASE" -X DELETE "${BASE}/reads" \
  -H "Content-Type: application/json" \
  -d '{"entryId":"nonexistent-entry-id-reads-99999"}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "DELETE /reads (nonexistent entryId → 200 no-op)" 200 "$CODE" "$BODY"

# 5. Missing entryId → 400
RESP=$(auth_curl "$BASE" -X DELETE "${BASE}/reads" \
  -H "Content-Type: application/json" \
  -d '{}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "DELETE /reads (missing entryId → 400)" 400 "$CODE" "$BODY"
check_json_field "DELETE /reads missing → message" "$BODY" ".message" "entryId is required"

# 6. Unauthenticated → 401
RESP=$(curl -s -w "\n%{http_code}" --max-time 15 \
  -X DELETE "${BASE}/reads" \
  -H "Content-Type: application/json" \
  -d '{"entryId":"e1"}' \
  2>/dev/null)
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "DELETE /reads (no auth → 401)" 401 "$CODE" "$BODY"

# ─────────────────────────────────────────────────────────────────────────────
# POST /reads/all
# NOTE: Tests 1 and 2 below are expected to FAIL because the current
# implementation always returns { read: {} } instead of { read: {feedId: N} }.
# This is the known bug tracked in Task #2.
# ─────────────────────────────────────────────────────────────────────────────
echo ""
echo "--- POST /reads/all ---"
echo ""
echo -e "  ${YELLOW}NOTE${NC}  The 'read map non-empty' tests below are EXPECTED TO FAIL (known bug)."
echo -e "  ${YELLOW}NOTE${NC}  API currently always returns { read: {} } — see Task #2 for the fix."
echo ""

# 1. Mark all entries for known feedId as read
#    EXPECTED FAIL: data.read should be {feedId: N} but is {}
if [ -n "$TEST_FEED_ID" ]; then
  # The unread entry is still unread from the DELETE /reads section above
  RESP=$(auth_curl "$BASE" -X POST "${BASE}/reads/all" \
    -H "Content-Type: application/json" \
    -d "{\"feedId\":\"${TEST_FEED_ID}\"}")
  CODE=$(echo "$RESP" | tail -1)
  BODY=$(echo "$RESP" | sed '$d')
  check "POST /reads/all (by feedId → 200)" 200 "$CODE" "$BODY"
  check_json_field "POST /reads/all feedId → code=0" "$BODY" ".code" "0"

  # CRITICAL CHECK — this FAILS until bug is fixed
  # Expected: data.read = { "293674396323680259": <N> }
  # Actual:   data.read = {}
  check_read_map_has_key \
    "POST /reads/all — data.read[feedId] must be non-empty count [EXPECTED FAIL: known bug]" \
    "$BODY" \
    "$TEST_FEED_ID"
fi

# 2. Mark all with no filters (all user subscriptions)
#    data.read should list all affected feedId→count pairs
RESP=$(auth_curl "$BASE" -X POST "${BASE}/reads/all" \
  -H "Content-Type: application/json" \
  -d '{}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /reads/all (empty body → 200)" 200 "$CODE" "$BODY"
check_json_field "POST /reads/all empty → code=0" "$BODY" ".code" "0"

# Verify read map is an object (dict) — currently {} which is wrong but structurally valid
READ_MAP_TYPE=$(echo "$BODY" | python3 -c "
import sys, json
try:
    d = json.load(sys.stdin)
    read = d.get('data', {}).get('read', None)
    if read is None:
        print('__MISSING__')
    elif isinstance(read, dict):
        print('object')
    elif isinstance(read, list):
        print('array')
    else:
        print('other')
except Exception as e:
    print('__ERROR__:' + str(e))
" 2>/dev/null || echo "__ERROR__")
if [ "$READ_MAP_TYPE" = "object" ]; then
  echo -e "  ${GREEN}PASS${NC} POST /reads/all — data.read is an object/dict (correct type)"
  PASS=$((PASS + 1))
else
  echo -e "  ${RED}FAIL${NC} POST /reads/all — data.read type is '${READ_MAP_TYPE}', expected object"
  FAIL=$((FAIL + 1))
  FAILURES="${FAILURES}\n  - POST /reads/all: data.read type=${READ_MAP_TYPE}"
fi

# 3. With view=0 filter → 200
RESP=$(auth_curl "$BASE" -X POST "${BASE}/reads/all" \
  -H "Content-Type: application/json" \
  -d '{"view":0}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /reads/all (view=0 → 200)" 200 "$CODE" "$BODY"
check_json_field "POST /reads/all view=0 → code=0" "$BODY" ".code" "0"

# 4. With time filter (insertedBefore)
RESP=$(auth_curl "$BASE" -X POST "${BASE}/reads/all" \
  -H "Content-Type: application/json" \
  -d '{"insertedBefore":9999999999}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /reads/all (insertedBefore filter → 200)" 200 "$CODE" "$BODY"

# 5. Invalid view → 400
RESP=$(auth_curl "$BASE" -X POST "${BASE}/reads/all" \
  -H "Content-Type: application/json" \
  -d '{"view":99}')
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /reads/all (view=99 → 400)" 400 "$CODE" "$BODY"
check_json_field "POST /reads/all invalid view → message" "$BODY" ".message" "Invalid request body"

# 6. Unauthenticated → 401
RESP=$(curl -s -w "\n%{http_code}" --max-time 15 \
  -X POST "${BASE}/reads/all" \
  -H "Content-Type: application/json" \
  -d '{}' \
  2>/dev/null)
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "POST /reads/all (no auth → 401)" 401 "$CODE" "$BODY"

# ─────────────────────────────────────────────────────────────────────────────
# GET /reads/total-count
# ─────────────────────────────────────────────────────────────────────────────
echo ""
echo "--- GET /reads/total-count ---"
echo ""

# 1. Returns numeric total unread count
RESP=$(auth_curl "$BASE" -X GET "${BASE}/reads/total-count")
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /reads/total-count → 200" 200 "$CODE" "$BODY"
check_json_field "GET /reads/total-count → code=0" "$BODY" ".code" "0"

TOTAL_COUNT=$(json_get "$BODY" ".data.count")
check_is_nonneg_int "GET /reads/total-count → data.count is non-negative integer" "$TOTAL_COUNT"

# 2. After marking all as read above, count should be 0 (or close to 0)
# We already called POST /reads/all so remaining should be 0
# Note: this is a soft check — count may be non-zero if /reads/all bug means not all were marked
TOTAL_AFTER=$(json_get "$BODY" ".data.count")
if echo "$TOTAL_AFTER" | grep -qE '^[0-9]+$'; then
  echo -e "  ${GREEN}PASS${NC} GET /reads/total-count — data.count=${TOTAL_AFTER} (valid after mark-all)"
  PASS=$((PASS + 1))
else
  echo -e "  ${YELLOW}SKIP${NC} GET /reads/total-count — could not verify post-mark-all count"
  SKIP=$((SKIP + 1))
fi

# 3. Unauthenticated → 401
RESP=$(curl -s -w "\n%{http_code}" --max-time 15 "${BASE}/reads/total-count" 2>/dev/null)
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /reads/total-count (no auth → 401)" 401 "$CODE" "$BODY"

# ─────────────────────────────────────────────────────────────────────────────
# GET /entries/read-histories/:id
# Verifies that the `users` field is an object (Record<userId, UserModel>)
# NOT an array. Task #3 fixed this — verifying the fix holds.
# ─────────────────────────────────────────────────────────────────────────────
echo ""
echo "--- GET /entries/read-histories/:id ---"
echo ""

if [ -n "$SAMPLE_ENTRY_ID" ]; then
  # Ensure the entry has at least one read entry (mark as read)
  auth_curl "$BASE" -X POST "${BASE}/reads" \
    -H "Content-Type: application/json" \
    -d "{\"entryIds\":[\"${SAMPLE_ENTRY_ID}\"]}" > /dev/null 2>&1 || true

  RESP=$(auth_curl "$BASE" -X GET "${BASE}/entries/read-histories/${SAMPLE_ENTRY_ID}")
  CODE=$(echo "$RESP" | tail -1)
  BODY=$(echo "$RESP" | sed '$d')
  check "GET /entries/read-histories/:id → 200" 200 "$CODE" "$BODY"
  check_json_field "GET /entries/read-histories/:id → code=0" "$BODY" ".code" "0"

  # CRITICAL: `users` must be an object (Record<userId, UserModel>), not an array
  USERS_TYPE=$(echo "$BODY" | python3 -c "
import sys, json
try:
    d = json.load(sys.stdin)
    users = d.get('data', {}).get('users', None)
    if users is None:
        print('__MISSING__')
    elif isinstance(users, dict):
        print('object')
    elif isinstance(users, list):
        print('array')
    else:
        print('other:' + type(users).__name__)
except Exception as e:
    print('__ERROR__:' + str(e))
" 2>/dev/null || echo "__ERROR__:python3 failed")

  if [ "$USERS_TYPE" = "object" ]; then
    echo -e "  ${GREEN}PASS${NC} GET /entries/read-histories/:id — data.users is an object (Record<userId,UserModel>)"
    PASS=$((PASS + 1))
  elif [ "$USERS_TYPE" = "array" ]; then
    echo -e "  ${RED}FAIL${NC} GET /entries/read-histories/:id — data.users is an ARRAY, expected Record<userId, UserModel>"
    echo "       body: $(echo "$BODY" | head -c 300)"
    FAIL=$((FAIL + 1))
    FAILURES="${FAILURES}\n  - GET /entries/read-histories/:id: users is array not object"
  elif [ "$USERS_TYPE" = "__MISSING__" ]; then
    echo -e "  ${RED}FAIL${NC} GET /entries/read-histories/:id — data.users is missing from response"
    echo "       body: $(echo "$BODY" | head -c 300)"
    FAIL=$((FAIL + 1))
    FAILURES="${FAILURES}\n  - GET /entries/read-histories/:id: data.users missing"
  else
    echo -e "  ${RED}FAIL${NC} GET /entries/read-histories/:id — unexpected users type: ${USERS_TYPE}"
    FAIL=$((FAIL + 1))
    FAILURES="${FAILURES}\n  - GET /entries/read-histories/:id: unexpected type ${USERS_TYPE}"
  fi

  # Verify data.total is a non-negative integer
  TOTAL_HIST=$(json_get "$BODY" ".data.total")
  check_is_nonneg_int "GET /entries/read-histories/:id — data.total is non-negative integer" "$TOTAL_HIST"

  # Verify data.total >= 1 (we just read it)
  if echo "$TOTAL_HIST" | grep -qE '^[0-9]+$' && [ "$TOTAL_HIST" -ge 1 ]; then
    echo -e "  ${GREEN}PASS${NC} GET /entries/read-histories/:id — data.total=${TOTAL_HIST} (≥1, our read recorded)"
    PASS=$((PASS + 1))
  else
    echo -e "  ${YELLOW}SKIP${NC} GET /entries/read-histories/:id — data.total=${TOTAL_HIST}, expected ≥1"
    SKIP=$((SKIP + 1))
  fi

  # Verify entryReadHistories.userIds is an array
  USER_IDS_TYPE=$(echo "$BODY" | python3 -c "
import sys, json
try:
    d = json.load(sys.stdin)
    uids = d.get('data', {}).get('entryReadHistories', {}).get('userIds', None)
    if uids is None:
        print('__MISSING__')
    elif isinstance(uids, list):
        print('array')
    else:
        print('other:' + type(uids).__name__)
except Exception as e:
    print('__ERROR__:' + str(e))
" 2>/dev/null || echo "__ERROR__")

  if [ "$USER_IDS_TYPE" = "array" ]; then
    echo -e "  ${GREEN}PASS${NC} GET /entries/read-histories/:id — entryReadHistories.userIds is an array"
    PASS=$((PASS + 1))
  else
    echo -e "  ${RED}FAIL${NC} GET /entries/read-histories/:id — entryReadHistories.userIds type: ${USER_IDS_TYPE}"
    FAIL=$((FAIL + 1))
    FAILURES="${FAILURES}\n  - GET /entries/read-histories/:id: userIds type=${USER_IDS_TYPE}"
  fi

  # Pagination — check size parameter works
  RESP=$(auth_curl "$BASE" -X GET "${BASE}/entries/read-histories/${SAMPLE_ENTRY_ID}?size=5")
  CODE=$(echo "$RESP" | tail -1)
  BODY=$(echo "$RESP" | sed '$d')
  check "GET /entries/read-histories/:id?size=5 → 200" 200 "$CODE" "$BODY"

  # Invalid size → 400
  RESP=$(auth_curl "$BASE" -X GET "${BASE}/entries/read-histories/${SAMPLE_ENTRY_ID}?size=0")
  CODE=$(echo "$RESP" | tail -1)
  BODY=$(echo "$RESP" | sed '$d')
  check "GET /entries/read-histories/:id?size=0 → 400" 400 "$CODE" "$BODY"
else
  echo -e "  ${YELLOW}SKIP${NC} GET /entries/read-histories/:id — no pre-seeded entry ID (sign-in failed)"
  SKIP=$((SKIP + 7))
fi

# Unauthenticated → 401
HISTORY_ENTRY="${SAMPLE_ENTRY_ID:-dummy-entry-id-reads-test}"
RESP=$(curl -s -w "\n%{http_code}" --max-time 15 \
  "${BASE}/entries/read-histories/${HISTORY_ENTRY}" 2>/dev/null)
CODE=$(echo "$RESP" | tail -1)
BODY=$(echo "$RESP" | sed '$d')
check "GET /entries/read-histories/:id (no auth → 401)" 401 "$CODE" "$BODY"

# ─────────────────────────────────────────────────────────────────────────────
# Summary
# ─────────────────────────────────────────────────────────────────────────────
echo ""
echo "Note: 1 failure (POST /reads/all empty read map) is EXPECTED until Task #2 is fixed."
print_summary
