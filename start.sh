#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════
#  ChatApp — local development runner
#
#  Installs dependencies for BOTH projects and starts them together:
#    • Backend  → http://localhost:5000  (Express + Socket.io)
#    • Frontend → http://localhost:5173  (React + Vite)
#
#  Usage:  bash start.sh        (works on macOS / Linux / Git-Bash on Windows)
# ═══════════════════════════════════════════════════════════════════════
set -e

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo ""
echo "💬 ChatApp — local runner"
echo "─────────────────────────────"

echo ""
echo "📦 Installing server dependencies (server/)..."
(cd "$ROOT_DIR/server" && npm install)

echo ""
echo "📦 Installing client dependencies (client/)..."
(cd "$ROOT_DIR/client" && npm install)

echo ""
echo "✅ Dependencies installed."
echo ""
echo "🚀 Starting both projects locally:"
echo "   • Frontend : http://localhost:5173"
echo "   • Backend  : http://localhost:5000  (REST + Socket.io)"
echo ""
echo "   Press Ctrl+C to stop both."
echo ""

# Stop both processes together on Ctrl+C
trap 'echo ""; echo "👋 Stopping…"; kill 0' INT TERM EXIT

(cd "$ROOT_DIR/server" && npm run dev) &
SERVER_PID=$!

(cd "$ROOT_DIR/client" && npm run dev) &
CLIENT_PID=$!

wait $SERVER_PID $CLIENT_PID
