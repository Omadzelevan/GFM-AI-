#!/usr/bin/env bash
set -euo pipefail

BASE_URL="${1:-http://127.0.0.1:8000}"
curl -fsS -X POST "$BASE_URL/api/demo/reset" \
  -H "X-User-Id: usr_nino" \
  -H "Content-Type: application/json"
echo
