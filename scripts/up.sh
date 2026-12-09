#!/usr/bin/env bash
# npm run up: the dev server on port 3000 plus an ngrok tunnel to it. Ctrl+C stops both.
cd "$(dirname "$0")/.."
# ngrok logs to stdout so it does not take over the terminal; show only its public URL and errors
ngrok http 3000 --log=stdout --log-format=logfmt > >(grep --line-buffered -oE 'url=https://[^ ]+|lvl=(eror|crit).*') &
NGROK=$!
trap 'kill $NGROK 2>/dev/null' EXIT
NODE_OPTIONS=--max-old-space-size=4096 next dev -p 3000
