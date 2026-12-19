#!/usr/bin/env bash
# Starts the telemetry site in the background unless it's already answering, and waits for it.
# Used by start.sh and run_all.sh. Log: /tmp/fsae-web.log. Stop it: kill "$(cat /tmp/fsae-web.pid)"
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WEB_PORT="${WEB_PORT:-3001}"
WEB_LOG=/tmp/fsae-web.log
WEB_PID=/tmp/fsae-web.pid
URL="http://localhost:$WEB_PORT"

if curl -fsS -o /dev/null "$URL/api/sessions" 2>/dev/null; then
  echo "Telemetry site is up at $URL."
  exit 0
fi

echo "Starting the telemetry site in the background (log: $WEB_LOG). The first start builds it, about a minute."
WEB_PORT="$WEB_PORT" nohup "$SCRIPT_DIR/run_web.sh" >"$WEB_LOG" 2>&1 &
echo $! >"$WEB_PID"
for _ in $(seq 1 240); do
  curl -fsS -o /dev/null "$URL" 2>/dev/null && { echo "Telemetry site: $URL"; exit 0; }
  kill -0 "$(cat "$WEB_PID")" 2>/dev/null || break
  sleep 1
done
tail -20 "$WEB_LOG" >&2
echo "error: the telemetry site didn't start (full log: $WEB_LOG)" >&2
exit 1
