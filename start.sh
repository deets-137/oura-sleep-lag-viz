#!/bin/bash
# Start both the API and frontend dev servers.
# Ctrl+C kills both.

cd "$(dirname "$0")"

(cd back_end && npm run dev) &
BACK_PID=$!

(cd front_end && npm run dev) &
FRONT_PID=$!

trap "kill $BACK_PID $FRONT_PID 2>/dev/null; exit" INT TERM
wait
