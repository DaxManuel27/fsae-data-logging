#!/usr/bin/env bash
# Runs the telemetry site (web/) on http://localhost:3001 in the foreground. Ctrl-C stops it.
#   1. checks Node.js is installed (brew install node)
#   2. installs npm packages if they're missing or package-lock.json changed
#   3. builds the site if anything under web/ changed since the last build
#   4. runs it in production mode
# It reads InfluxDB with the read-only token in web/.env.local (scripts/setup_web.sh writes it).
#
# Usage (from the repo root): scripts/run_web.sh
#   WEB_PORT=4000 scripts/run_web.sh   another port
#   scripts/run_web.sh --dev           hot-reloading dev server instead, for working on the site
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WEB_DIR="$(cd "$SCRIPT_DIR/../web" && pwd)"
WEB_PORT="${WEB_PORT:-3001}"

if ! command -v npm >/dev/null 2>&1; then
  echo "error: Node.js not found. Install it with: brew install node" >&2
  exit 1
fi
cd "$WEB_DIR"

if [[ ! -d node_modules || package-lock.json -nt node_modules/.package-lock.json ]]; then
  echo "Installing the site's npm packages."
  npm ci --no-audit --no-fund
fi

if [[ ! -f .env.local ]]; then
  echo "warning: web/.env.local is missing; the site can't read InfluxDB. Run scripts/setup_web.sh." >&2
fi

if [[ "${1:-}" == "--dev" ]]; then
  exec npx next dev --port "$WEB_PORT"
fi

# Rebuild when any source file is newer than the last build.
if [[ ! -f .next/BUILD_ID ]] || [[ -n "$(find . -path ./node_modules -prune -o -path ./.next -prune -o -type f -newer .next/BUILD_ID -print -quit)" ]]; then
  echo "Building the site."
  npm run build
fi

echo "Telemetry site: http://localhost:$WEB_PORT"
exec npx next start --port "$WEB_PORT"
