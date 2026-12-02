#!/usr/bin/env bash
set -euo pipefail
BASE="${BASE_URL:?BASE_URL is required}"
EMAIL="${SMOKE_EMAIL:?SMOKE_EMAIL is required}"
PASSWORD="${SMOKE_PASSWORD:?SMOKE_PASSWORD is required}"
CURL=(curl -fsS)
if [[ -n "${CURL_OPTS:-}" ]]; then read -r -a extra <<< "$CURL_OPTS"; CURL+=("${extra[@]}"); fi
COOKIE="$(mktemp)"
trap 'rm -f "$COOKIE"' EXIT

"${CURL[@]}" "$BASE/api/v1/health/ready" >/dev/null
CSRF="$("${CURL[@]}" -c "$COOKIE" "$BASE/api/v1/auth/me" | jq -r '.csrfToken')"
LOGIN="$(jq -nc --arg email "$EMAIL" --arg password "$PASSWORD" '{email: $email, password: $password}')"
"${CURL[@]}" -b "$COOKIE" -c "$COOKIE" -H "content-type: application/json" -H "x-csrf-token: $CSRF" \
  -d "$LOGIN" "$BASE/api/v1/auth/login" >/dev/null
"${CURL[@]}" -b "$COOKIE" "$BASE/api/v1/auth/me" | jq -e '.user.role == "owner"' >/dev/null
"${CURL[@]}" -b "$COOKIE" "$BASE/api/v1/dashboard?range=today" >/dev/null
"${CURL[@]}" -b "$COOKIE" "$BASE/api/v1/members?limit=1" >/dev/null
"${CURL[@]}" -b "$COOKIE" "$BASE/api/v1/billing/dues?limit=1" >/dev/null
echo "smoke ok"
