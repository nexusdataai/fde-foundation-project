#!/usr/bin/env bash
# Install Incident Copilot backend into the active venv (run from backend/ after source .venv/bin/activate).
set -euo pipefail
cd "$(dirname "$0")/.."
python -m pip install -U pip setuptools wheel
python -m pip install -r requirements.txt
python -m pip install -e . --no-deps
echo ""
echo "Installed. Start API:"
echo '  export PYTHONPATH=src'
echo '  export UVICORN_RELOAD=1   # optional, local laptop only'
echo "  python -m serve           # or: python -m uvicorn app:app --host 127.0.0.1 --port 8100"