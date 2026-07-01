#!/usr/bin/env bash
set -euo pipefail

# Detect repo root
if [[ -n "${CLAUDE_PROJECT_DIR:-}" ]]; then
  REPO_ROOT="$CLAUDE_PROJECT_DIR"
else
  REPO_ROOT="$(git rev-parse --show-toplevel)"
fi

cd "$REPO_ROOT"

log() { echo "[dev.sh] $*"; }

kill_port() {
  local port=$1
  local pids
  pids=$(lsof -ti :"$port" 2>/dev/null || true)
  if [[ -n "$pids" ]]; then
    log "Killing processes on port $port..."
    echo "$pids" | xargs kill -9 2>/dev/null || true
    sleep 1
  fi
}

cmd_web() {
  log "Restarting frontend (dev:web)..."
  kill_port 2233
  nohup pnpm dev:web > /tmp/folo-web.log 2>&1 &
  sleep 3
  if lsof -ti :2233 >/dev/null 2>&1; then
    log "Frontend running → http://localhost:2233/"
  else
    log "Frontend may still be starting, check: tail -f /tmp/folo-web.log"
  fi
}

cmd_forage() {
  log "Restarting forage backend..."
  kill_port 3000
  (cd apps/forage && nohup pnpm dev > /tmp/folo-forage.log 2>&1 &)
  sleep 2
  if lsof -ti :3000 >/dev/null 2>&1; then
    log "Forage running → http://localhost:3000/"
  else
    log "Forage may still be starting, check: tail -f /tmp/folo-forage.log"
  fi
}

cmd_db() {
  log "Starting postgres + redis via docker compose (db only)..."
  docker compose up -d postgres redis
  log "Waiting for healthy status..."
  docker compose exec postgres pg_isready -U follow -d follow 2>/dev/null && log "Postgres ready" || log "Postgres starting..."
  docker compose exec redis redis-cli -a follow_redis_dev ping 2>/dev/null && log "Redis ready" || log "Redis starting..."
}

cmd_all() {
  cmd_db
  cmd_forage
  cmd_web
  log "All services started."
}

cmd_stop() {
  log "Stopping local dev processes..."
  kill_port 2233
  kill_port 3000
  log "Stopped. (Docker db/redis untouched — use 'docker compose down' to stop those)"
}

cmd_status() {
  echo "=== Dev Server Status ==="
  for pair in "2233:frontend" "3000:forage"; do
    port="${pair%%:*}"
    name="${pair##*:}"
    if lsof -ti :"$port" >/dev/null 2>&1; then
      echo "  $name (port $port): running"
    else
      echo "  $name (port $port): stopped"
    fi
  done
  echo "=== Docker ==="
  docker compose ps --format "table {{.Name}}\t{{.Status}}" 2>/dev/null || echo "  docker compose not available"
}

usage() {
  cat <<EOF
Usage: bash scripts/dev.sh [command]

Commands:
  (default)   Restart frontend only (port 2233)
  all         Restart everything: db + redis + forage + frontend
  forage      Restart forage backend only (port 3000)
  db          Start postgres + redis via docker compose
  stop        Kill frontend + forage processes
  status      Show running services
EOF
}

case "${1:-}" in
  all)    cmd_all ;;
  forage) cmd_forage ;;
  db)     cmd_db ;;
  stop)   cmd_stop ;;
  status) cmd_status ;;
  help|-h|--help) usage ;;
  *)      cmd_web ;;
esac
