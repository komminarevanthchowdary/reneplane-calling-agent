#!/usr/bin/env bash
# Reneplane Calling Agent — zero-cost setup helper.
# Safe by design: no sudo, no downloads, no code execution from the internet.
# It only checks what you have, prints exact next steps, and starts the
# simulation server (no real phone calls, no charges).
set -euo pipefail
cd "$(dirname "$0")/.."

echo "=== Reneplane Calling Agent — ZERO-COST edition ==="
echo "Software + models + hosting: Rs 0. Real phone minutes: paid later."
echo "Free way to reach clients now: send them the /live-call browser link."
echo

if command -v node >/dev/null 2>&1; then
  echo "[ok] Node found: $(node --version)  (need 20+)"
else
  echo "[missing] Node.js 20+ — install free from https://nodejs.org then re-run."
  exit 1
fi

if command -v docker >/dev/null 2>&1; then
  echo "[ok] Docker found: $(docker --version)"
  echo "     Optional free LLM stack:"
  echo "       docker compose -f docker-compose.free.yml up --build"
  echo "       docker compose -f docker-compose.free.yml exec ollama ollama pull llama3.2:3b"
else
  echo "[info] Docker not found — not required. Rule brain + browser voice are already free."
fi

echo
echo "Optional Dograh self-host (visual builder, BSD, ~8 GB RAM)."
echo "Review any curl|bash installer yourself before running it. NOT run here:"
echo "  curl -fsSL https://get.dograh.com | bash"
echo "  then open http://localhost:3010  (close cloud signup, turn telemetry off)"
echo
echo "Starting simulation server (no real calls will be placed)..."
echo "  Dialer:    http://localhost:8787/"
echo "  Live call: http://localhost:8787/live-call   <- send this link to clients"
echo "  Dashboard: http://localhost:8787/dashboard"
echo "Press Ctrl+C to stop."
echo
CALL_PROVIDER=simulation exec node server/src/index.js
