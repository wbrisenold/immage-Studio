#!/usr/bin/env bash
# Run the built app in an isolated headless Sway session on Wayland.
# Uses the pinned tidynest/headless-wayland-harness: persistent virtual
# pointer and virtual keyboard; host cursor, focus and workspaces stay untouched.
set -euo pipefail
root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
cd "$root" || exit 1

tool="$root/tools/headless-wayland-harness"
pin_file="$tool/PIN"
source_url="https://github.com/tidynest/headless-wayland-harness"
cache=${HEADLESS_WAYLAND_CACHE:-$tool/.cache}
upstream="$cache/upstream"
hgui="$upstream/hgui"
launcher=${HEADLESS_WAYLAND_LAUNCHER:-${XDG_RUNTIME_DIR:-${TMPDIR:-/tmp}}/hgui-app.sh}

usage() {
  cat <<'TXT'
usage: headless-wayland.sh setup
       headless-wayland.sh check
       headless-wayland.sh detect
       headless-wayland.sh open [-r WxH]
       headless-wayland.sh stop
       headless-wayland.sh <hgui command> [args...]

  setup    clone the pinned harness, build vp and link ~/.local/bin/hgui (Wayland only)
  check    report Wayland host, dependencies, pinned source and install state
  detect   print wayland or not-wayland; exit 0 only on a Wayland session

  open     run RUN_CMD from config/project.env inside an isolated headless
           Sway session with virtual pointer and keyboard (default 1280x800)

  shot FILE.png                  screenshot the sandbox
  move X Y | click [X Y]         move or left-click the virtual pointer
  down [X Y] | up [X Y]          press and hold or release the left button
  drag X1 Y1 X2 Y2 [steps]       drag with the virtual pointer
  scroll DY                      scroll the vertical wheel
  key KEY | tab [N] | type TEXT  press keys or type text with the virtual keyboard
  status | stop                  inspect or stop the sandbox

The sandbox has its own WAYLAND_DISPLAY and seat. It never moves the host
cursor, steals host focus or switches the host workspace.
TXT
}

fail() { printf 'headless-wayland: %s\n' "$*" >&2; exit 2; }

commit=$(sed -n 's/^commit: //p' "$pin_file" 2>/dev/null | head -1)
[ -n "$commit" ] || fail "PIN is missing or unreadable at $pin_file"

on_wayland() {
  [ "${XDG_SESSION_TYPE:-}" = wayland ] || [ -n "${WAYLAND_DISPLAY:-}" ]
}

missing_deps() {
  local out="" c
  for c in gcc pkg-config wayland-scanner sway grim wtype python3 git; do
    command -v "$c" >/dev/null 2>&1 || out="${out:+$out }$c"
  done
  if command -v pkg-config >/dev/null 2>&1 && ! pkg-config --exists wayland-client >/dev/null 2>&1; then
    out="${out:+$out }wayland-client-dev"
  fi
  printf '%s' "$out"
}

licence_ok() {
  [ -f "$1/LICENSE" ] && grep -q 'MIT License' "$1/LICENSE" &&
    grep -q 'Permission is hereby granted' "$1/LICENSE" &&
    grep -q 'Eric Jingryd' "$1/LICENSE"
}

required_files_ok() {
  local dir=$1 f
  for f in hgui install.sh share/sway-headless.conf.template src/vp.c \
    protocol/wlr-virtual-pointer-unstable-v1.xml; do
    [ -f "$dir/$f" ] || return 1
  done
  [ -x "$dir/hgui" ] && [ -x "$dir/install.sh" ]
}

cache_commit() { git -C "$upstream" rev-parse HEAD 2>/dev/null || true; }
cache_dirty() { [ -n "$(git -C "$upstream" status --porcelain --untracked-files=no 2>/dev/null)" ]; }

source_ok() {
  [ -d "$upstream" ] || return 1
  [ "$(cache_commit)" = "$commit" ] || return 1
  ! cache_dirty || return 1
  licence_ok "$upstream" || return 1
  required_files_ok "$upstream"
}

harness_ready() {
  source_ok || return 1
  [ -x "$upstream/build/vp" ] && [ -x "$hgui" ]
}

hgui_link_ok() {
  [ -n "${HOME:-}" ] && [ -d "$upstream" ] || return 1
  local link="$HOME/.local/bin/hgui" target
  [ -L "$link" ] && [ -x "$link" ] || return 1
  target=$(readlink "$link" 2>/dev/null || true)
  [ "$target" = "$hgui" ] || [ "$target" = "$(cd "$upstream" && pwd -P)/hgui" ]
}

installed_ok() {
  harness_ready || return 1
  hgui_link_ok
}

require_harness() {
  harness_ready ||
    fail "harness is not installed or the cache is not at the pin; run ./bin/tpl headless setup on Wayland"
}

ensure_source() {
  if [ -d "$upstream" ]; then
    local found
    found=$(cache_commit)
    [ "$found" = "$commit" ] ||
      fail "source moved: $upstream is at ${found:-unknown}, pinned at $commit. Remove $cache and retry."
    if cache_dirty; then
      fail "source cache has local changes at $upstream; remove $cache and retry"
    fi
    licence_ok "$upstream" || fail "licence check failed at $upstream/LICENSE"
    required_files_ok "$upstream" || fail "source cache is incomplete at $upstream; remove $cache and retry"
    return 0
  fi
  command -v git >/dev/null 2>&1 || fail "git is missing; install git to fetch the pinned harness"
  local tmp="$upstream.tmp.$$" found
  mkdir -p "$(dirname "$cache")"
  rm -rf "$tmp"
  mkdir -p "$tmp"
  if ! git -C "$tmp" init -q; then
    rm -rf "$tmp"
    fail "fetch failed: cannot initialize git in $tmp"
  fi
  if ! git -C "$tmp" remote add origin "$source_url"; then
    rm -rf "$tmp"
    fail "fetch failed: cannot add the source remote"
  fi
  if ! git -C "$tmp" fetch -q --depth 1 origin "$commit" 2>/dev/null; then
    if ! git -C "$tmp" fetch -q origin 2>/dev/null; then
      rm -rf "$tmp"
      fail "fetch failed at the pinned commit. Check the network and retry."
    fi
  fi
  if ! git -C "$tmp" checkout -q --detach "$commit"; then
    rm -rf "$tmp"
    fail "fetch failed: cannot check out the pinned commit $commit"
  fi
  found=$(git -C "$tmp" rev-parse HEAD 2>/dev/null || true)
  if [ "$found" != "$commit" ]; then
    rm -rf "$tmp"
    fail "source moved: fetched ${found:-unknown}, pinned at $commit. Nothing used."
  fi
  if ! licence_ok "$tmp"; then
    rm -rf "$tmp"
    fail "licence check failed: the fetched source is not the pinned MIT licence. Nothing used."
  fi
  if ! required_files_ok "$tmp"; then
    rm -rf "$tmp"
    fail "fetch failed: required harness files are missing at the pinned commit. Nothing used."
  fi
  mv "$tmp" "$upstream"
  printf '{"source": "%s", "commit": "%s", "licence": "MIT"}\n' \
    "$source_url" "$commit" >"$cache/fetch.lock"
}

cmd_setup() {
  [ $# -eq 0 ] || fail "setup takes no arguments"
  on_wayland ||
    fail "not on a Wayland session; setup runs when XDG_SESSION_TYPE=wayland or WAYLAND_DISPLAY is set"
  local missing
  missing=$(missing_deps)
  [ -z "$missing" ] ||
    fail "missing dependencies: $missing. Arch: sudo pacman -S --needed gcc pkgconf wayland sway grim wtype python git"
  if installed_ok; then
    printf 'headless-wayland: ready (pinned %s, %s)\n' "${commit:0:12}" "$hgui"
    return 0
  fi
  ensure_source
  printf '==> headless-wayland: installing pinned %s\n' "${commit:0:12}"
  if ! (cd "$upstream" && ./install.sh); then
    fail "install.sh failed at $upstream; check the dependency output above"
  fi
  [ -x "$upstream/build/vp" ] || fail "install.sh did not build $upstream/build/vp"
  hgui_link_ok || fail "install.sh did not link ~/.local/bin/hgui to $hgui"
  printf 'headless-wayland: ready (pinned %s, %s)\n' "${commit:0:12}" "$hgui"
}

cmd_detect() {
  [ $# -eq 0 ] || fail "detect takes no arguments"
  if on_wayland; then
    printf 'wayland\n'
  else
    printf 'not-wayland\n'
    return 1
  fi
}

cmd_check() {
  [ $# -eq 0 ] || fail "check takes no arguments"
  local host=not-wayland deps src=missing inst=missing missing state="not ready"
  on_wayland && host=wayland
  missing=$(missing_deps)
  if [ -z "$missing" ]; then deps=ready; else deps="missing:$missing"; fi
  if source_ok; then src=cached; elif [ -d "$upstream" ]; then src=stale; fi
  if installed_ok; then inst=installed; fi
  if [ "$host" = wayland ] && [ -z "$missing" ] && [ "$src" = cached ] && [ "$inst" = installed ]; then
    state=ready
  fi
  printf 'headless-wayland %s %s (host %s, deps %s, source %s, install %s)\n' \
    "${commit:0:12}" "$state" "$host" "$deps" "$src" "$inst"
  [ "$state" = ready ]
}

cmd_open() {
  local res=1280x800
  while [ $# -gt 0 ]; do
    case "$1" in
      -r|--res)
        [ $# -ge 2 ] || fail "--res needs WxH"
        res=$2
        shift 2
        ;;
      -h|--help) usage; exit 0 ;;
      *) fail "unknown open option: $1" ;;
    esac
  done
  [[ "$res" =~ ^[0-9]+x[0-9]+$ ]] || fail "resolution must be WxH, for example 1280x800"
  require_harness
  if [ -f config/project.env ]; then
    # shellcheck disable=SC1091
    . config/project.env
  fi
  [ -n "${RUN_CMD:-}" ] ||
    fail "RUN_CMD is not set; add it to config/project.env (see config/project.env.example)"
  mkdir -p "$(dirname "$launcher")"
  {
    printf '#!/usr/bin/env bash\n'
    printf 'set -euo pipefail\n'
    printf 'cd %q\n' "$root"
    printf 'RUN_CMD=%q\n' "$RUN_CMD"
    printf 'exec bash -c "$RUN_CMD"\n'
  } >"$launcher"
  chmod +x "$launcher"
  "$hgui" start -r "$res" -- bash "$launcher"
  printf 'Sandbox app launched via RUN_CMD.\n'
  printf 'Drive it:\n'
  printf '  ./bin/tpl headless shot /tmp/frame.png\n'
  printf '  ./bin/tpl headless click X Y\n'
  printf '  ./bin/tpl headless key Tab\n'
  printf '  ./bin/tpl headless type "hello"\n'
  printf '  ./bin/tpl headless status\n'
  printf '  ./bin/tpl headless stop\n'
}

cmd=${1:-}
[ $# -gt 0 ] && shift || true
case "$cmd" in
  ""|help|-h|--help) usage ;;
  setup) cmd_setup "$@" ;;
  check) cmd_check "$@" ;;
  detect) cmd_detect "$@" ;;
  open) cmd_open "$@" ;;
  stop)
    if [ -x "$hgui" ]; then "$hgui" stop "$@"; fi
    rm -f "$launcher"
    ;;
  *)
    require_harness
    exec "$hgui" "$cmd" "$@"
    ;;
esac
