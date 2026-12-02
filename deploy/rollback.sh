#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
COMPOSE_FILE="${COMPOSE_FILE:-compose.prod.yml}"
ENV_FILE="${ENV_FILE:-.env}"
PREVIOUS="${1:-$(cat releases/previous)}"
# .env values can contain spaces, so read keys instead of sourcing the file.
read_env() { awk -F= -v key="$1" '$1 == key { sub(/^[^=]*=/, ""); print; exit }' "$ENV_FILE"; }
PUBLIC_URL="${PUBLIC_URL:-$(read_env PUBLIC_URL)}"
PUBLIC_URL="${PUBLIC_URL:-https://$(read_env DOMAIN)}"
SMOKE_EMAIL="${SMOKE_EMAIL:-$(read_env SMOKE_EMAIL)}"
SMOKE_PASSWORD="${SMOKE_PASSWORD:-$(read_env SMOKE_PASSWORD)}"
CURL=(curl -fsS)
if [[ -n "${CURL_OPTS:-}" ]]; then read -r -a extra <<< "$CURL_OPTS"; CURL+=("${extra[@]}"); fi

IMAGE_TAG="$PREVIOUS" docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" up -d
ready=0
for _ in $(seq 1 60); do
  if "${CURL[@]}" "$PUBLIC_URL/api/v1/health/ready" >/dev/null 2>&1; then ready=1; break; fi
  sleep 2
done
if [[ "$ready" != "1" ]]; then echo "health check timed out: $PUBLIC_URL" >&2; exit 1; fi
BASE_URL="$PUBLIC_URL" SMOKE_EMAIL="${SMOKE_EMAIL:?}" SMOKE_PASSWORD="${SMOKE_PASSWORD:?}" ./smoke.sh
echo "$PREVIOUS" > releases/current
echo "rollback ok: $PREVIOUS"
