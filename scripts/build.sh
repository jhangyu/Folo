#!/usr/bin/env bash
set -euo pipefail

# Detect repo root
if [[ -n "${CLAUDE_PROJECT_DIR:-}" ]]; then
  REPO_ROOT="$CLAUDE_PROJECT_DIR"
else
  REPO_ROOT="$(git rev-parse --show-toplevel)"
fi

cd "$REPO_ROOT"

log() {
  echo "[build.sh] $*"
}

check_node_modules() {
  if [[ ! -d node_modules ]]; then
    log "node_modules not found, running pnpm install first..."
    pnpm install
  fi
}

cmd_install() {
  log "Running pnpm install..."
  pnpm install
}

cmd_packages() {
  check_node_modules
  log "Building packages..."
  pnpm exec turbo run build --filter="./packages/**/*"
}

cmd_folo() {
  check_node_modules
  log "Building Folo (web frontend)..."
  pnpm exec turbo run Folo#build:web
}

cmd_forage() {
  check_node_modules
  log "Building Forage (API server)..."
  cd apps/forage && pnpm build
}

cmd_forage_bundle() {
  check_node_modules
  log "Building Forage esbuild bundle..."
  cd apps/forage && node esbuild.config.mjs
}

cmd_typecheck() {
  check_node_modules
  log "Running typecheck..."
  pnpm exec turbo typecheck
}

cmd_lint() {
  check_node_modules
  log "Running lint..."
  pnpm run lint
}

cmd_test() {
  check_node_modules
  log "Running tests..."
  CI=1 pnpm --recursive run test
}

cmd_docker() {
  log "Building Docker images (forage + folo)..."
  docker compose build forage folo
}

cmd_docker_forage() {
  log "Building Docker image: forage (API server)..."
  docker compose build forage
}

cmd_docker_folo() {
  log "Building Docker image: folo (web frontend)..."
  docker compose build folo
}

cmd_docker_dev() {
  log "Starting Docker dev environment..."
  docker compose -f docker-compose-dev.yml up -d
}

cmd_all() {
  log "Running full pipeline: install → packages → typecheck → folo → forage"
  cmd_install
  cmd_packages
  cmd_typecheck
  cmd_folo
  cmd_forage
  log "Full pipeline complete."
}

usage() {
  cat <<EOF
Usage: $(basename "$0") <command>

Commands:
  install         Run pnpm install
  packages        Build all packages (turbo filter ./packages/**/*)
  folo            Build Folo web frontend (turbo Folo#build:web)
  forage          Build Forage API server (tsc --noEmit)
  forage-bundle   Build Forage esbuild bundle (forage.bundle.js)
  typecheck       Run turbo typecheck
  lint            Run lint
  test            Run all tests (CI=1)
  docker          Build all Docker images (forage + folo)
  docker-forage   Build Docker image: forage only
  docker-folo     Build Docker image: folo only
  docker-dev      Start Docker dev environment (docker-compose-dev.yml)
  all             Full pipeline: install → packages → typecheck → folo → forage
  help            Show this help message
EOF
}

COMMAND="${1:-help}"

case "$COMMAND" in
  install)        cmd_install ;;
  packages)       cmd_packages ;;
  folo)           cmd_folo ;;
  forage)         cmd_forage ;;
  forage-bundle)  cmd_forage_bundle ;;
  typecheck)      cmd_typecheck ;;
  lint)           cmd_lint ;;
  test)           cmd_test ;;
  docker)         cmd_docker ;;
  docker-forage)  cmd_docker_forage ;;
  docker-folo)    cmd_docker_folo ;;
  docker-dev)     cmd_docker_dev ;;
  all)            cmd_all ;;
  help|*)         usage ;;
esac
