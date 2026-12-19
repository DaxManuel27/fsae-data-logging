#!/usr/bin/env bash
# Gives the telemetry site (web/) its own read-only InfluxDB token. Safe to re-run:
#   1. if web/.env.local already has a token that can read the bucket, does nothing
#   2. otherwise creates a token that can only READ the bucket (no writes, no other buckets)
#      with the admin token from .env, and writes web/.env.local (git-ignored, mode 600)
#
# Usage (from the repo root): scripts/setup_web.sh [--new]
#   --new  create a fresh token even if the current one works
# start.sh and run_all.sh call this, so you normally don't run it by hand.
# To revoke a token: influx auth list, then influx auth delete --id <id>.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
ENV_FILE="${ENV_FILE:-$REPO_ROOT/.env}"
WEB_ENV="$REPO_ROOT/web/.env.local"
GRAFANA_PORT="${GRAFANA_PORT:-3000}"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "error: $ENV_FILE not found. Copy .env.example to .env and fill it in." >&2
  exit 1
fi
set -a; source "$ENV_FILE"; set +a
for var in INFLUXDB_V2_URL INFLUXDB_V2_ORG INFLUXDB_V2_TOKEN INFLUXDB_BUCKET; do
  if [[ -z "${!var:-}" ]]; then
    echo "error: $var is empty in $ENV_FILE" >&2
    exit 1
  fi
done

# Value of KEY in web/.env.local, or empty.
web_env() {
  [[ -f "$WEB_ENV" ]] && sed -n "s/^$1=//p" "$WEB_ENV" | tail -1 || true
}

# True if the token can run an InfluxQL query against the bucket (what the site does).
token_works() {
  local body
  body="$(curl -fsS -G "$INFLUXDB_V2_URL/query" \
    -H "Authorization: Token $1" \
    --data-urlencode "db=$INFLUXDB_BUCKET" \
    --data-urlencode 'q=SHOW TAG VALUES WITH KEY = "session"' 2>/dev/null)" || return 1
  ! grep -q '"error"' <<<"$body"
}

GRAFANA_URL="$(web_env GRAFANA_URL)"
GRAFANA_URL="${GRAFANA_URL:-http://localhost:$GRAFANA_PORT}"
CURRENT="$(web_env INFLUX_TOKEN)"

if [[ "${1:-}" != "--new" && -n "$CURRENT" ]] && token_works "$CURRENT"; then
  echo "web/.env.local has a working read-only token; nothing to do."
  exit 0
fi

export INFLUX_HOST="$INFLUXDB_V2_URL" INFLUX_ORG="$INFLUXDB_V2_ORG" INFLUX_TOKEN="$INFLUXDB_V2_TOKEN"
BUCKET_ID="$(influx bucket list --name "$INFLUXDB_BUCKET" --hide-headers 2>/dev/null | awk 'NR==1 {print $1}')" || true
if [[ -z "$BUCKET_ID" ]]; then
  echo "error: bucket '$INFLUXDB_BUCKET' not found. Run scripts/setup_influx.sh first." >&2
  exit 1
fi

echo "Creating a read-only InfluxDB token for the telemetry site (bucket '$INFLUXDB_BUCKET')."
TOKEN="$(influx auth create \
  --org "$INFLUXDB_V2_ORG" \
  --read-bucket "$BUCKET_ID" \
  --description "fsae telemetry site (read-only)" \
  --json | python3 -c 'import json, sys; print(json.load(sys.stdin)["token"])')"

umask 077
cat >"$WEB_ENV" <<ENV
# Written by scripts/setup_web.sh. Git-ignored; never commit it.
# INFLUX_TOKEN can only read the '$INFLUXDB_BUCKET' bucket.
INFLUX_URL=$INFLUXDB_V2_URL
INFLUX_BUCKET=$INFLUXDB_BUCKET
INFLUX_TOKEN=$TOKEN
GRAFANA_URL=$GRAFANA_URL
ENV
chmod 600 "$WEB_ENV"

if token_works "$TOKEN"; then
  echo "Wrote web/.env.local; the token can read the bucket."
else
  echo "warning: wrote web/.env.local, but a test query with the new token failed." >&2
  echo "Check that scripts/setup_influx.sh created the DBRP mapping." >&2
fi
