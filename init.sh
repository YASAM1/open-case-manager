#!/usr/bin/env bash
# init.sh: one command to get Open Case Manager running from any checkpoint.
# Installs dependencies, prepares the database, seeds made-up sample data on first run, starts the app.
set -euo pipefail
cd "$(dirname "$0")"

if [ ! -f .env ]; then
  echo "Missing .env. Copy .env.example to .env and fill it in first." >&2
  exit 1
fi

if [ -f package.json ]; then
  [ -d node_modules ] || npm install
  mkdir -p data uploads
  if npm run | grep -q " db:migrate"; then npm run db:migrate; fi
  if [ ! -f data/.seeded ] && npm run | grep -q " seed"; then
    npm run seed && touch data/.seeded
  fi
  echo "Starting Open Case Manager at http://localhost:3000"
  exec npm run dev
else
  echo "No app yet. Only setup files exist. Ask Claude Code to scaffold the app." >&2
fi
