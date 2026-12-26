#!/usr/bin/env bash
# Build is the caller's job (bin/tpl open). This starts the newest binary.
set -euo pipefail
root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
cd "$root" || exit 1
if [ -f config/project.env ]; then
  # shellcheck disable=SC1091
  . config/project.env
fi
if [ -z "${RUN_CMD:-}" ]; then
  printf 'RUN_CMD is not set. Add the launch command to config/project.env.\n'
  exit 0
fi
log="${TMPDIR:-/tmp}/tpl-run-$(date +%s).log"
# WebKit helpers reset SIGHUP, so detach the whole app from the terminal.
launcher=(nohup)
if command -v setsid >/dev/null; then
  launcher+=(setsid)
fi
"${launcher[@]}" bash -c "$RUN_CMD" </dev/null >"$log" 2>&1 &
pid=$!
sleep 2
if kill -0 "$pid" 2>/dev/null; then
  printf 'Started: %s\nPID: %s\nLog: %s\n' "$RUN_CMD" "$pid" "$log"
  exit 0
fi
status=0
wait "$pid" || status=$?
if [ "$status" -eq 0 ]; then
  printf 'Ran to completion (exit 0): %s\nLog: %s\n' "$RUN_CMD" "$log"
  exit 0
fi
printf 'Failed with exit %s: %s\nLog: %s\n' "$status" "$RUN_CMD" "$log"
tail -20 "$log" || true
exit 1
