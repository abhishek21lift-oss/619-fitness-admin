#!/usr/bin/env bash
set -euo pipefail
BASE="${BASE:-http://localhost:3002}"
COOKIE="$(mktemp)"
trap 'rm -f "$COOKIE"' EXIT

curl -fsS "$BASE/api/v1/health/ready" >/dev/null
CSRF="$(curl -fsS -c "$COOKIE" "$BASE/api/v1/auth/me" | node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8")).csrfToken')"
curl -fsS -b "$COOKIE" -c "$COOKIE" -H "content-type: application/json" -H "x-csrf-token: $CSRF" \
  -d '{"email":"admin@ydl.local","password":"admin123"}' "$BASE/api/v1/auth/login" >/dev/null
curl -fsS -b "$COOKIE" "$BASE/api/v1/auth/me" | node -e '
  const body = JSON.parse(require("fs").readFileSync(0, "utf8"));
  if (!body.user || body.user.role !== "owner") process.exit(1);
'
echo "smoke ok"
