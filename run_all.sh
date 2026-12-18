#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
export HARDHAT_TELEMETRY_DISABLED=1
export CI=true

PIDS=()
cleanup() {
  echo ""
  echo "Stopping FinChain Forge services..."
  for pid in "${PIDS[@]:-}"; do
    kill "$pid" 2>/dev/null || true
  done
}
trap cleanup EXIT INT TERM

echo "1/5 Starting local Hardhat node on 127.0.0.1:8545..."
(cd "$ROOT_DIR/contracts" && npx hardhat node > "$ROOT_DIR/hardhat.log" 2>&1) &
PIDS+=($!)

for i in $(seq 1 30); do
  if "$ROOT_DIR/.venv/bin/python" -c "import requests; requests.post('http://127.0.0.1:8545', json={'jsonrpc':'2.0','method':'eth_blockNumber','params':[],'id':1}, timeout=1)" >/dev/null 2>&1; then
    break
  fi
  sleep 0.5
done

echo "2/5 Deploying LoanManager.sol to localhost..."
(cd "$ROOT_DIR/contracts" && npx hardhat run scripts/deploy.js --network localhost)

echo "3/5 Starting FastAPI backend on 127.0.0.1:8000..."
"$ROOT_DIR/.venv/bin/python" -m uvicorn app.main:app --app-dir "$ROOT_DIR/backend" --host 127.0.0.1 --port 8000 > "$ROOT_DIR/backend.log" 2>&1 &
PIDS+=($!)

echo "4/5 Seeding demo users, products, and sample loans..."
"$ROOT_DIR/.venv/bin/python" "$ROOT_DIR/scripts/seed_demo.py"

echo "5/5 Starting React + Vite frontend on http://localhost:5173 ..."
echo "================================================================"
echo "  Frontend: http://localhost:5173"
echo "  API Docs: http://127.0.0.1:8000/docs"
echo "  Press Ctrl+C to stop all services."
echo "================================================================"
(cd "$ROOT_DIR/frontend" && npm run dev) &
PIDS+=($!)

wait
