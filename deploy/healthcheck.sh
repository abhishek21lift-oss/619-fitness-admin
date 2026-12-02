#!/usr/bin/env bash
set -euo pipefail
THRESHOLD="${DISK_THRESHOLD:-80}"
USE="$(df -P "${DATA_PATH:-/}" | awk 'NR==2 {gsub("%","",$5); print $5}')"
if (( USE >= THRESHOLD )); then
  if [[ -n "${ALERT_WEBHOOK_URL:-}" ]]; then
    curl -fsS -m 10 -X POST -H 'content-type: application/json' \
      -d "{\"text\":\"YDL disk at ${USE}% on ${DATA_PATH:-/}\"}" "$ALERT_WEBHOOK_URL" >/dev/null
  fi
  echo "disk ${USE}% >= ${THRESHOLD}%"
  exit 1
fi
echo "disk ok: ${USE}%"
