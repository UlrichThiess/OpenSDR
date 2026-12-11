#!/bin/zsh
set -e

project_dir="${0:A:h}"
cd "$project_dir"
if [[ "$(git rev-parse --show-toplevel)" != "$project_dir" || ! -f Start.command ]]; then
    print -u2 "Bitte Update.command im OpenSDR-Git-Hauptverzeichnis starten."
    exit 1
fi

# Nur den OpenSDR-Startserver beenden, keine fremden Programme auf diesem Port.
server_pids=("${(@f)$(lsof -nP -t -iTCP:4173 -sTCP:LISTEN 2>/dev/null || true)}")
for server_pid in "${server_pids[@]}"; do
    [[ -n "$server_pid" ]] || continue
    server_command=$(ps -p "$server_pid" -o command=) || continue
    if [[ "$server_command" != *scripts/serve.py* ]]; then
        print -u2 "Port 4173 wird von einem anderen Programm verwendet (PID $server_pid)."
        exit 1
    fi
done
for server_pid in "${server_pids[@]}"; do
    [[ -n "$server_pid" ]] || continue
    print "Beende OpenSDR-Server (PID $server_pid) ..."
    kill "$server_pid"
done

for attempt in {1..50}; do
    if ! lsof -nP -t -iTCP:4173 -sTCP:LISTEN >/dev/null 2>&1; then
        print "Aktualisiere OpenSDR ..."
        git pull --ff-only
        print "Starte OpenSDR ..."
        exec zsh ./Start.command
    fi
    sleep 0.1
done
print -u2 "Port 4173 ist noch belegt. OpenSDR wurde nicht neu gestartet."
exit 1
