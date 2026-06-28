#!/usr/bin/env bash
# Setup dev environment for forage
# Usage: bash scripts/forage/setup-dev.sh
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

echo "=== [1/5] Checking prerequisites ==="
command -v docker >/dev/null || { echo "ERROR: docker not found"; exit 1; }
command -v pnpm >/dev/null || { echo "ERROR: pnpm not found"; exit 1; }
node -v

echo "=== [2/5] Creating .env files (if missing) ==="
if [ ! -f .env ]; then
  AUTH_SECRET=$(openssl rand -base64 32)
  cat > .env <<EOF
POSTGRES_USER=follow
POSTGRES_PASSWORD=follow_dev_2026
POSTGRES_DB=follow
POSTGRES_PORT=5433
REDIS_PASSWORD=follow_redis_dev
REDIS_PORT=6379
SERVER_PORT=3000
BETTER_AUTH_URL=http://localhost:3000
AUTH_SECRET=${AUTH_SECRET}
CORS_ORIGIN=http://localhost:5173
EOF
  echo "  Created .env (root)"
else
  echo "  .env (root) already exists, skipping"
fi

if [ ! -f apps/forage/.env ]; then
  # Read values from root .env
  source .env
  cat > apps/forage/.env <<EOF
DATABASE_URL=postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@localhost:${POSTGRES_PORT}/${POSTGRES_DB}
REDIS_URL=redis://:${REDIS_PASSWORD}@localhost:${REDIS_PORT:-6379}
REDIS_PASSWORD=${REDIS_PASSWORD}
PORT=${SERVER_PORT:-3000}
BETTER_AUTH_URL=${BETTER_AUTH_URL:-http://localhost:${SERVER_PORT:-3000}}
NODE_ENV=development
AUTH_SECRET=${AUTH_SECRET}
CORS_ORIGIN=${CORS_ORIGIN:-http://localhost:5173}
DB_POOL_MAX=20
REQUIRE_EMAIL_VERIFICATION=false
EOF
  echo "  Created apps/forage/.env"
else
  echo "  apps/forage/.env already exists, skipping"
fi

echo "=== [3/5] Starting PostgreSQL + Redis ==="
docker compose up -d postgres redis
echo "  Waiting for healthy status..."
timeout 30 bash -c 'until docker compose ps | grep -q "(healthy).*5432" && docker compose ps | grep -q "(healthy).*6379"; do sleep 2; done' || {
  echo "  Containers not healthy after 30s, checking status:"
  docker compose ps
}
docker compose ps

echo "=== [4/5] Fixing serialize-error for pg-boss ==="
# pg-boss@12.22.0 requires serialize-error@^13, but root package.json pins v2.1.0
# With shamefully-hoist=true, pg-boss gets the wrong version
CURRENT_VER=$(node -e "try{console.log(require('serialize-error/package.json').version)}catch{console.log('missing')}" 2>/dev/null)
if [ "$CURRENT_VER" != "13.0.1" ]; then
  echo "  serialize-error is v${CURRENT_VER}, replacing with v13.0.1..."
  TMPDIR=$(mktemp -d)
  cd "$TMPDIR"
  npm pack serialize-error@13.0.1 --silent 2>/dev/null
  tar xzf serialize-error-13.0.1.tgz
  # Also get non-error dependency
  npm pack non-error@0.1.0 --silent 2>/dev/null
  tar xzf non-error-0.1.0.tgz -C . --strip-components=0
  cd "$(git rev-parse --show-toplevel)"
  rm -rf node_modules/serialize-error
  cp -r "$TMPDIR/package" node_modules/serialize-error
  if [ ! -d node_modules/non-error ]; then
    mkdir -p node_modules/non-error
    tar xzf "$TMPDIR/non-error-0.1.0.tgz" -C node_modules/non-error --strip-components=1
  fi
  rm -rf "$TMPDIR"
  echo "  serialize-error upgraded to v13.0.1"
else
  echo "  serialize-error is already v13.0.1"
fi

echo "=== [5/5] Running Drizzle migrations ==="
cd apps/forage
if [ -z "$(ls -A drizzle/ 2>/dev/null | grep -v meta)" ]; then
  echo "  No migration files found, generating..."
  pnpm db:generate
fi
pnpm db:migrate
echo ""
echo "=== Setup complete ==="
echo "  Start server: cd apps/forage && pnpm dev"
echo "  PostgreSQL:   localhost:$(grep POSTGRES_PORT ../../.env | cut -d= -f2)"
echo "  Redis:        localhost:$(grep REDIS_PORT ../../.env | cut -d= -f2)"
