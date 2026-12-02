#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
DUMP="${1:?usage: restore.sh <dump.age> <target-db> [uploads.tar.age]}"
TARGET="${2:?usage: restore.sh <dump.age> <target-db> [uploads.tar.age]}"
UPLOADS_ARCHIVE="${3:-}"
COMPOSE_FILE="${COMPOSE_FILE:-compose.prod.yml}"
ENV_FILE="${ENV_FILE:-.env}"
TMP="$(mktemp)"
trap 'rm -f "$TMP"' EXIT

LIVE_DB="$(docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" exec -T postgres \
  sh -c 'printf %s "$POSTGRES_DB"')"
if [[ "$TARGET" == "$LIVE_DB" ]]; then
  echo "refusing to restore over the live database: $TARGET" >&2
  exit 1
fi

age -d -i "${BACKUP_AGE_IDENTITY:?}" -o "$TMP" "$DUMP"
docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" exec -T postgres \
  sh -c 'dropdb -U "$POSTGRES_USER" --if-exists "$1"' sh "$TARGET"
docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" exec -T postgres \
  sh -c 'createdb -U "$POSTGRES_USER" "$1"' sh "$TARGET"
docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" exec -T postgres \
  sh -c 'pg_restore -U "$POSTGRES_USER" -d "$1"' sh "$TARGET" < "$TMP"
docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" exec -T postgres \
  sh -c 'psql -U "$POSTGRES_USER" -d "$1" -c "SELECT count(*) AS clients FROM clients; SELECT count(*) AS payments FROM payments;"' sh "$TARGET"

if [[ -n "$UPLOADS_ARCHIVE" ]]; then
  UPLOADS_DIR="${RESTORE_UPLOADS_DIR:-/tmp/ydl-uploads-restore}"
  mkdir -p "$UPLOADS_DIR"
  age -d -i "$BACKUP_AGE_IDENTITY" "$UPLOADS_ARCHIVE" | tar -C "$UPLOADS_DIR" -xf -
  echo "uploads restored to $UPLOADS_DIR"
fi
echo "restore ok: $TARGET"
