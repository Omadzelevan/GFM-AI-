#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FRONTEND_DIR="$REPO_ROOT/frontend"

if [[ -d "$HOME/.local/node-v22.14.0-linux-x64/bin" ]]; then
  export PATH="$HOME/.local/node-v22.14.0-linux-x64/bin:$PATH"
fi

cd "$FRONTEND_DIR"
export BACKEND_URL="${BACKEND_URL:-http://127.0.0.1:8000}"
if [[ "${1:-}" == "--prod" ]]; then
  exec npm run start -- -p 3000
fi
exec npm run dev -- -p 3000
