#!/bin/zsh
cd "$(dirname "$0")" || exit 1
python3 OpenSDR/scripts/serve.py 4173 --root "$PWD" &
server_pid=$!
trap 'kill "$server_pid" 2>/dev/null' EXIT
sleep 1
if ! kill -0 "$server_pid" 2>/dev/null; then
    wait "$server_pid"
    exit 1
fi
open -a "Google Chrome" "http://127.0.0.1:4173/"
wait "$server_pid"
