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

PID_DIR="$REPO_ROOT/.dev-pids"
mkdir -p "$PID_DIR"

# Recursively kill a process and all its descendants.
kill_tree() {
  local pid=$1
  # Find children first (depth-first), then kill bottom-up
  local children
  children=$(pgrep -P "$pid" 2>/dev/null || true)
  for child in $children; do
    kill_tree "$child"
  done
  kill "$pid" 2>/dev/null || true
}

# Kill a service by its PID file (full process tree), then fall back to port + pattern kill.
kill_service() {
  local name=$1
  local port=$2
  local pidfile="$PID_DIR/$name.pid"

  if [[ -f "$pidfile" ]]; then
    local pid
    pid=$(cat "$pidfile")
    if ps -p "$pid" >/dev/null 2>&1; then
      log "Killing $name process tree (pid $pid)..."
      kill_tree "$pid"
      sleep 1
    fi
    rm -f "$pidfile"
  fi

  # Fallback: kill anything still on the port
  local pids
  pids=$(lsof -ti :"$port" 2>/dev/null || true)
  if [[ -n "$pids" ]]; then
    log "Killing remaining processes on port $port..."
    echo "$pids" | xargs kill -9 2>/dev/null || true
    sleep 1
  fi

  # Fallback: pattern-based kill for orphaned children
  if [[ "$name" == "forage" ]]; then
    pkill -f "tsx.*apps/forage" 2>/dev/null || true
    pkill -f "node.*apps/forage/src" 2>/dev/null || true
  fi
}

cmd_web() {
  log "Restarting frontend (dev:web)..."
  kill_service web 2233
  nohup pnpm dev:web > /tmp/folo-web.log 2>&1 &
  echo $! > "$PID_DIR/web.pid"
  sleep 3
  if lsof -ti :2233 >/dev/null 2>&1; then
    log "Frontend running → http://localhost:2233/"
  else
    log "Frontend may still be starting, check: tail -f /tmp/folo-web.log"
  fi
}

cmd_forage() {
  log "Restarting forage backend..."
  kill_service forage 3000
  (cd apps/forage && nohup pnpm dev > /tmp/folo-forage.log 2>&1 &
   echo $! > "$PID_DIR/forage.pid")
  sleep 2
  if lsof -ti :3000 >/dev/null 2>&1; then
    log "Forage running → http://localhost:3387/"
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
  kill_service web 2233
  kill_service forage 3000
  log "Stopped. (Docker db/redis untouched — use 'down' to stop those too)"
}

cmd_down() {
  cmd_stop
  log "Stopping docker containers..."
  docker compose down
  log "All services stopped."
}

cmd_restart() {
  log "Full restart: stopping everything then starting all services..."
  cmd_stop
  cmd_all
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
  (default)   Start everything: db + redis + forage + frontend
  restart     Stop all then start everything
  web         Restart frontend only (port 2233)
  forage      Restart forage backend only (port 3000)
  db          Start postgres + redis via docker compose
  stop        Kill frontend + forage processes (docker untouched)
  down        Stop everything including docker containers
  status      Show running services
EOF
}

case "${1:-}" in
  ""|--)      cmd_all ;;
  all)        cmd_all ;;
  restart)    cmd_restart ;;
  web)        cmd_web ;;
  forage)     cmd_forage ;;
  db)         cmd_db ;;
  stop)       cmd_stop ;;
  down)       cmd_down ;;
  status)     cmd_status ;;
  help|-h|--help) usage ;;
  *)
    log "Unknown command: $1"
    usage
    exit 1
    ;;
esac
