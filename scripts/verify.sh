#!/usr/bin/env bash
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PYTHON_BIN="python3"
if [[ -x "$REPO_ROOT/.venv/bin/python" ]]; then
  PYTHON_BIN="$REPO_ROOT/.venv/bin/python"
elif [[ -x "$REPO_ROOT/../.venv/bin/python" ]]; then
  PYTHON_BIN="$REPO_ROOT/../.venv/bin/python"
fi

if [[ -d "$HOME/.local/node-v22.14.0-linux-x64/bin" ]]; then
  export PATH="$HOME/.local/node-v22.14.0-linux-x64/bin:$PATH"
fi

cd "$REPO_ROOT/backend"
"$PYTHON_BIN" -m pytest tests -q

if [[ "${1:-}" == "--build-frontend" ]]; then
  cd "$REPO_ROOT/frontend"
  npm run build
fi
