#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")"
COMPOSE_FILE="${COMPOSE_FILE:-compose.prod.yml}"
ENV_FILE="${ENV_FILE:-.env}"
BACKUP_DIR="${BACKUP_DIR:?BACKUP_DIR is required}"
STAMP="$(date -u +%Y-%m-%dT%H%M%S)"
DUMP="$BACKUP_DIR/ydl-$STAMP.dump"
UPLOADS="$BACKUP_DIR/uploads-$STAMP.tar"
mkdir -p "$BACKUP_DIR"

alert() {
  if [[ -n "${ALERT_WEBHOOK_URL:-}" ]]; then
    curl -fsS -m 10 -X POST -H 'content-type: application/json' \
      -d "{\"text\":\"YDL backup failed: $1\"}" "$ALERT_WEBHOOK_URL" >/dev/null || true
  fi
}
trap 'alert "line $LINENO"' ERR

docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" exec -T postgres \
  sh -c 'pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB"' > "$DUMP"
docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" exec -T api \
  tar -C /data -cf - uploads > "$UPLOADS"

age -r "${BACKUP_AGE_RECIPIENT:?}" -o "$DUMP.age" "$DUMP"
age -r "$BACKUP_AGE_RECIPIENT" -o "$UPLOADS.age" "$UPLOADS"
rm -f "$DUMP" "$UPLOADS"
sha256sum "$DUMP.age" "$UPLOADS.age" > "$BACKUP_DIR/SHA256SUMS-$STAMP"

find "$BACKUP_DIR" -type f -mtime +14 -delete

if [[ -n "${BACKUP_REMOTE:-}" ]]; then
  rsync -a "$BACKUP_DIR/" "$BACKUP_REMOTE/"
fi

if [[ -n "${BACKUP_PING_URL:-}" ]]; then
  curl -fsS -m 10 "$BACKUP_PING_URL" >/dev/null
fi
echo "backup ok: $STAMP"
