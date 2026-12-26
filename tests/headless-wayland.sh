#!/usr/bin/env bash
# Offline tests for the pinned headless Wayland harness wrapper.
set -uo pipefail
root=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
script="$root/scripts/headless-wayland.sh"
tool="$root/tools/headless-wayland-harness"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
pass=0
fail=0
ok() { printf 'ok   %s\n' "$1"; pass=$((pass + 1)); }
bad() { printf 'FAIL %s\n' "$1"; fail=$((fail + 1)); }

[ -x "$script" ] || { printf 'FAIL scripts/headless-wayland.sh is not executable\n'; exit 1; }

pin_commit=$(sed -n 's/^commit: //p' "$tool/PIN" 2>/dev/null)
if [ -f "$tool/PIN" ] &&
  grep -qx 'source: https://github.com/tidynest/headless-wayland-harness' "$tool/PIN" &&
  grep -qx 'name: headless-wayland-harness' "$tool/PIN" &&
  [[ "$pin_commit" =~ ^[0-9a-f]{40}$ ]]; then
  ok "the pin names the upstream source and commit"
else
  bad "the pin names the upstream source and commit"
fi

if [ -s "$tool/LICENSE" ] && grep -qi 'MIT License' "$tool/LICENSE" &&
  grep -q 'Eric Jingryd' "$tool/LICENSE" &&
  [ ! -e "$tool/upstream" ] && [ -x "$script" ] &&
  grep -q 'tools/headless-wayland-harness/.cache/' "$root/.gitignore"; then
  ok "the licence and pin live under tools/; the source is fetched, not vendored"
else
  bad "the licence and pin live under tools/; the source is fetched, not vendored"
fi

if grep -q 'headless-wayland.sh detect' "$root/scripts/init-repo.sh" &&
  grep -q 'HEADLESS_WAYLAND_AUTOSETUP' "$root/scripts/init-repo.sh" &&
  ! grep -q 'XDG_SESSION_TYPE' "$root/scripts/init-repo.sh"; then
  ok "init asks the harness script whether the host is on Wayland"
else
  bad "init asks the harness script whether the host is on Wayland"
fi

fake_home="$work/home"
fake_bin="$work/bin"
mkdir -p "$fake_home" "$fake_bin"
for c in gcc pkg-config wayland-scanner sway grim wtype; do
  printf '#!/bin/sh\nexit 0\n' >"$fake_bin/$c"
  chmod +x "$fake_bin/$c"
done
export GIT_CALLS="$work/git.calls"
export INSTALL_CALLS="$work/install.calls"
export HGUI_CALLS="$work/hgui.calls"
REAL_GIT=$(command -v git)
export REAL_GIT
printf '#!/bin/sh\nexit 1\n' >"$fake_bin/gh"
chmod +x "$fake_bin/gh"

cat >"$fake_bin/git" <<'SH'
#!/bin/sh
printf '%s\n' "$*" >>"${GIT_CALLS:?}"
dir=""
if [ "${1:-}" = "-C" ]; then
  dir=$2
  shift 2
fi
case "${1:-}" in
  init)
    mkdir -p "$dir"
    cp -R "${FAKE_HARNESS:?}/." "$dir/"
    ;;
  rev-parse) printf '%s\n' "${FAKE_COMMIT:?}" ;;
  status) [ "${FAKE_DIRTY:-0}" = 1 ] && printf ' M hgui\n' || true ;;
  remote|fetch|checkout) : ;;
  *)
    if [ -n "$dir" ]; then
      exec "${REAL_GIT:?}" -C "$dir" "$@"
    fi
    exec "${REAL_GIT:?}" "$@"
    ;;
esac
exit 0
SH
chmod +x "$fake_bin/git"

fixture="$work/fixture"
mkdir -p "$fixture/share" "$fixture/src" "$fixture/protocol"
cp "$tool/LICENSE" "$fixture/LICENSE"
cat >"$fixture/hgui" <<'SH'
#!/usr/bin/env bash
set -euo pipefail
printf '%s\n' "$*" >>"${HGUI_CALLS:?}"
if [ "${1:-}" = start ]; then
  shift
  while [ $# -gt 0 ] && [ "$1" != -- ]; do shift; done
  [ "${1:-}" = -- ] && shift
  export WAYLAND_DISPLAY=wayland-sandbox
  "$@"
fi
SH
cat >"$fixture/install.sh" <<'SH'
#!/usr/bin/env bash
set -euo pipefail
printf 'install\n' >>"${INSTALL_CALLS:?}"
here=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$here/build" "$HOME/.local/bin"
printf '#!/bin/sh\nexit 0\n' >"$here/build/vp"
chmod +x "$here/build/vp"
ln -sf "$here/hgui" "$HOME/.local/bin/hgui"
SH
chmod +x "$fixture/hgui" "$fixture/install.sh"
printf 'template\n' >"$fixture/share/sway-headless.conf.template"
printf 'int main(void){return 0;}\n' >"$fixture/src/vp.c"
printf '<xml/>\n' >"$fixture/protocol/wlr-virtual-pointer-unstable-v1.xml"

if out=$(env -u XDG_SESSION_TYPE -u WAYLAND_DISPLAY HOME="$fake_home" PATH="$fake_bin:$PATH" \
  HEADLESS_WAYLAND_CACHE="$work/cache-none" "$script" setup 2>&1); then
  bad "setup refuses a non-Wayland host"
else
  if grep -q 'not on a Wayland session' <<<"$out" && [ ! -e "$work/cache-none" ]; then
    ok "setup refuses a non-Wayland host and leaves no cache"
  else
    bad "setup refuses a non-Wayland host and leaves no cache"
    printf '%s\n' "$out"
  fi
fi

if out=$(env -u XDG_SESSION_TYPE -u WAYLAND_DISPLAY HOME="$fake_home" PATH="$fake_bin:$PATH" \
  HEADLESS_WAYLAND_CACHE="$work/cache-none" "$script" check 2>&1); then
  bad "check reports a non-Wayland host as not ready"
else
  if grep -q 'not ready' <<<"$out" && grep -q 'host not-wayland' <<<"$out"; then
    ok "check reports a non-Wayland host as not ready"
  else
    bad "check reports a non-Wayland host as not ready"
    printf '%s\n' "$out"
  fi
fi

if out=$(env -u XDG_SESSION_TYPE -u WAYLAND_DISPLAY "$script" detect 2>&1); then
  bad "detect exits non-zero off Wayland"
else
  if grep -qx 'not-wayland' <<<"$out"; then
    ok "detect exits non-zero off Wayland"
  else
    bad "detect exits non-zero off Wayland"
    printf '%s\n' "$out"
  fi
fi
if out=$(XDG_SESSION_TYPE=wayland "$script" detect 2>&1) && grep -qx 'wayland' <<<"$out"; then
  ok "detect reports a Wayland session"
else
  bad "detect reports a Wayland session"
  printf '%s\n' "$out"
fi

cache="$work/cache"
setup_env() {
  env XDG_SESSION_TYPE=wayland WAYLAND_DISPLAY=wayland-1 HOME="$fake_home" \
    PATH="$fake_bin:$PATH" HEADLESS_WAYLAND_CACHE="$cache" \
    FAKE_HARNESS="$fixture" FAKE_COMMIT="${1:-$pin_commit}" GIT_CALLS="$GIT_CALLS" \
    INSTALL_CALLS="$INSTALL_CALLS" HGUI_CALLS="$HGUI_CALLS" "$script" setup 2>&1
}
if out=$(setup_env); then
  if grep -q 'headless-wayland: ready' <<<"$out" &&
    [ -x "$cache/upstream/build/vp" ] &&
    [ -L "$fake_home/.local/bin/hgui" ] && [ -x "$fake_home/.local/bin/hgui" ] &&
    [ "$(wc -l <"$INSTALL_CALLS" | tr -d ' ')" = 1 ] &&
    grep -q 'tidynest/headless-wayland-harness' "$GIT_CALLS" &&
    grep -q "$pin_commit" "$GIT_CALLS"; then
    ok "setup fetches the pin, builds vp and links hgui"
  else
    bad "setup fetches the pin, builds vp and links hgui"
    printf '%s\n' "$out"
    cat "$GIT_CALLS" "$INSTALL_CALLS" 2>/dev/null
  fi
else
  bad "setup fetches the pin, builds vp and links hgui"
  printf '%s\n' "$out"
fi

if out=$(setup_env) && grep -q 'headless-wayland: ready' <<<"$out" &&
  [ "$(wc -l <"$INSTALL_CALLS" | tr -d ' ')" = 1 ]; then
  ok "a second setup is idempotent and does not rebuild"
else
  bad "a second setup is idempotent and does not rebuild"
  printf '%s\n' "$out"
fi

ln -sf /bin/true "$fake_home/.local/bin/hgui"
if out=$(env XDG_SESSION_TYPE=wayland WAYLAND_DISPLAY=wayland-1 HOME="$fake_home" \
  PATH="$fake_bin:$PATH" HEADLESS_WAYLAND_CACHE="$cache" FAKE_COMMIT="$pin_commit" \
  GIT_CALLS="$GIT_CALLS" INSTALL_CALLS="$INSTALL_CALLS" "$script" check 2>&1); then
  bad "check rejects a wrong hgui link"
else
  if grep -q 'install missing' <<<"$out"; then
    ok "check rejects a wrong hgui link"
  else
    bad "check rejects a wrong hgui link"
    printf '%s\n' "$out"
  fi
fi
if out=$(setup_env) && grep -q 'headless-wayland: ready' <<<"$out" &&
  [ "$(wc -l <"$INSTALL_CALLS" | tr -d ' ')" = 2 ] &&
  [ "$(readlink "$fake_home/.local/bin/hgui")" = "$cache/upstream/hgui" ]; then
  ok "setup repairs a wrong hgui link"
else
  bad "setup repairs a wrong hgui link"
  printf '%s\n' "$out"
fi

if out=$(env XDG_SESSION_TYPE=wayland WAYLAND_DISPLAY=wayland-1 HOME="$fake_home" \
  PATH="$fake_bin:$PATH" HEADLESS_WAYLAND_CACHE="$cache" FAKE_COMMIT="$pin_commit" \
  GIT_CALLS="$GIT_CALLS" INSTALL_CALLS="$INSTALL_CALLS" "$script" check 2>&1) &&
  grep -q 'ready (host wayland, deps ready, source cached, install installed)' <<<"$out"; then
  ok "check reports a ready Wayland host"
else
  bad "check reports a ready Wayland host"
  printf '%s\n' "$out"
fi

if out=$(env XDG_SESSION_TYPE=wayland WAYLAND_DISPLAY=wayland-1 HOME="$fake_home" \
  PATH="$fake_bin:$PATH" HEADLESS_WAYLAND_CACHE="$cache" FAKE_COMMIT=deadbeef \
  GIT_CALLS="$GIT_CALLS" INSTALL_CALLS="$INSTALL_CALLS" "$script" setup 2>&1); then
  bad "a moved cache fails closed"
else
  if grep -q 'source moved' <<<"$out"; then
    ok "a moved cache fails closed"
  else
    bad "a moved cache fails closed"
    printf '%s\n' "$out"
  fi
fi

bad_fixture="$work/bad-fixture"
cp -R "$fixture" "$bad_fixture"
printf 'GNU GENERAL PUBLIC LICENSE\n' >"$bad_fixture/LICENSE"
if out=$(env XDG_SESSION_TYPE=wayland WAYLAND_DISPLAY=wayland-1 HOME="$fake_home" \
  PATH="$fake_bin:$PATH" HEADLESS_WAYLAND_CACHE="$work/bad-cache" \
  FAKE_HARNESS="$bad_fixture" FAKE_COMMIT="$pin_commit" GIT_CALLS="$GIT_CALLS" \
  INSTALL_CALLS="$INSTALL_CALLS" "$script" setup 2>&1); then
  bad "a bad fetched licence fails closed"
else
  if grep -q 'licence check failed' <<<"$out" && [ ! -e "$work/bad-cache/upstream" ]; then
    ok "a bad fetched licence fails closed"
  else
    bad "a bad fetched licence fails closed"
    printf '%s\n' "$out"
  fi
fi

proj="$work/proj"
mkdir -p "$proj/scripts" "$proj/tools/headless-wayland-harness" "$proj/config" "$proj/bin" "$work/run"
cp "$script" "$proj/scripts/"
cp "$root/bin/tpl" "$proj/bin/"
cp "$tool/PIN" "$tool/LICENSE" "$proj/tools/headless-wayland-harness/"
app_log="$work/app.log"
cat >"$proj/config/project.env" <<EOF
RUN_CMD='printf "%s\\n" "\$WAYLAND_DISPLAY" > "$app_log"'
EOF
: >"$HGUI_CALLS"
if out=$(XDG_RUNTIME_DIR="$work/run" HOME="$fake_home" PATH="$fake_bin:$PATH" \
  HEADLESS_WAYLAND_CACHE="$cache" HGUI_CALLS="$HGUI_CALLS" \
  FAKE_COMMIT="$pin_commit" GIT_CALLS="$GIT_CALLS" \
  "$proj/bin/tpl" open --headless -r 1024x768 2>&1) &&
  [ -f "$app_log" ] && grep -qx 'wayland-sandbox' "$app_log" &&
  grep -q -- 'start -r 1024x768 -- bash' "$HGUI_CALLS"; then
  ok "open --headless runs RUN_CMD inside the sandbox with the configured size"
else
  bad "open --headless runs RUN_CMD inside the sandbox with the configured size"
  printf '%s\n' "$out"
  cat "$app_log" "$HGUI_CALLS" 2>/dev/null
fi

mv "$proj/config/project.env" "$proj/config/project.env.saved"
env_run="printf 'env-run\\n' > '$work/env.log'"
if out=$(XDG_RUNTIME_DIR="$work/run" HOME="$fake_home" PATH="$fake_bin:$PATH" \
  HEADLESS_WAYLAND_CACHE="$cache" HGUI_CALLS="$HGUI_CALLS" \
  FAKE_COMMIT="$pin_commit" GIT_CALLS="$GIT_CALLS" RUN_CMD="$env_run" \
  "$proj/bin/tpl" headless open 2>&1) &&
  [ -f "$work/env.log" ] && grep -qx 'env-run' "$work/env.log"; then
  ok "open uses RUN_CMD from the environment when config/project.env is absent"
else
  bad "open uses RUN_CMD from the environment when config/project.env is absent"
  printf '%s\n' "$out"
fi
mv "$proj/config/project.env.saved" "$proj/config/project.env"

if XDG_RUNTIME_DIR="$work/run" HOME="$fake_home" PATH="$fake_bin:$PATH" \
  HEADLESS_WAYLAND_CACHE="$cache" HGUI_CALLS="$HGUI_CALLS" FAKE_COMMIT="$pin_commit" GIT_CALLS="$GIT_CALLS" \
  "$proj/bin/tpl" headless click 100 200 >/dev/null 2>&1 &&
  XDG_RUNTIME_DIR="$work/run" HOME="$fake_home" PATH="$fake_bin:$PATH" \
  HEADLESS_WAYLAND_CACHE="$cache" HGUI_CALLS="$HGUI_CALLS" FAKE_COMMIT="$pin_commit" GIT_CALLS="$GIT_CALLS" \
  "$proj/bin/tpl" headless type "hello" >/dev/null 2>&1 &&
  XDG_RUNTIME_DIR="$work/run" HOME="$fake_home" PATH="$fake_bin:$PATH" \
  HEADLESS_WAYLAND_CACHE="$cache" HGUI_CALLS="$HGUI_CALLS" FAKE_COMMIT="$pin_commit" GIT_CALLS="$GIT_CALLS" \
  "$proj/bin/tpl" headless key Return >/dev/null 2>&1 &&
  XDG_RUNTIME_DIR="$work/run" HOME="$fake_home" PATH="$fake_bin:$PATH" \
  HEADLESS_WAYLAND_CACHE="$cache" HGUI_CALLS="$HGUI_CALLS" FAKE_COMMIT="$pin_commit" GIT_CALLS="$GIT_CALLS" \
  "$proj/bin/tpl" headless shot "$work/frame.png" >/dev/null 2>&1 &&
  grep -qx 'click 100 200' "$HGUI_CALLS" &&
  grep -qx 'type hello' "$HGUI_CALLS" &&
  grep -qx 'key Return' "$HGUI_CALLS" &&
  grep -qx "shot $work/frame.png" "$HGUI_CALLS"; then
  ok "pointer and keyboard commands are forwarded to the sandbox hgui"
else
  bad "pointer and keyboard commands are forwarded to the sandbox hgui"
  cat "$HGUI_CALLS"
fi

launcher="$work/run/hgui-app.sh"
if XDG_RUNTIME_DIR="$work/run" HOME="$fake_home" PATH="$fake_bin:$PATH" \
  HEADLESS_WAYLAND_CACHE="$cache" HGUI_CALLS="$HGUI_CALLS" \
  "$proj/bin/tpl" headless stop >/dev/null 2>&1 &&
  grep -qx 'stop' "$HGUI_CALLS" && [ ! -e "$launcher" ]; then
  ok "stop forwards to hgui and removes the launcher"
else
  bad "stop forwards to hgui and removes the launcher"
fi

cat >"$proj/config/project.env" <<'ENV'
RUN_CMD=""
ENV
if out=$(XDG_RUNTIME_DIR="$work/run" HOME="$fake_home" PATH="$fake_bin:$PATH" \
  HEADLESS_WAYLAND_CACHE="$cache" HGUI_CALLS="$HGUI_CALLS" \
  FAKE_COMMIT="$pin_commit" GIT_CALLS="$GIT_CALLS" \
  "$proj/bin/tpl" headless open 2>&1); then
  bad "open refuses an empty RUN_CMD"
else
  if grep -q 'RUN_CMD is not set' <<<"$out"; then
    ok "open refuses an empty RUN_CMD"
  else
    bad "open refuses an empty RUN_CMD"
    printf '%s\n' "$out"
  fi
fi

initproj="$work/initproj"
mkdir -p "$initproj/scripts" "$initproj/tools/headless-wayland-harness"
cp "$root/scripts/init-repo.sh" "$root/scripts/headless-wayland.sh" "$initproj/scripts/"
cp "$tool/PIN" "$tool/LICENSE" "$initproj/tools/headless-wayland-harness/"
old_slug=$(sed -n 's/^old_slug=//p' "$root/scripts/init-repo.sh" | head -1)
old_title=$(sed -n 's/^old_title="\(.*\)"$/\1/p' "$root/scripts/init-repo.sh" | head -1)
printf '# %s\n\nSee %s.\n' "$old_title" "$old_slug" >"$initproj/README.md"
git -C "$initproj" init -q
git -C "$initproj" add -A
git -C "$initproj" -c user.name=test -c user.email=test@example.com commit -qm init
git -C "$initproj" remote add origin https://github.com/demo/wayland-init.git
if out=$(cd "$initproj" && env -u HEADLESS_WAYLAND_AUTOSETUP \
  XDG_SESSION_TYPE=wayland WAYLAND_DISPLAY=wayland-1 \
  HOME="$fake_home" PATH="$fake_bin:$PATH" HEADLESS_WAYLAND_CACHE="$cache" \
  FAKE_HARNESS="$fixture" FAKE_COMMIT="$pin_commit" GIT_CALLS="$GIT_CALLS" \
  INSTALL_CALLS="$INSTALL_CALLS" HGUI_CALLS="$HGUI_CALLS" REAL_GIT="$REAL_GIT" \
  ./scripts/init-repo.sh --repo demo/wayland-init --title "Wayland Init" 2>&1) &&
  grep -q 'Wayland harness: ready' <<<"$out" &&
  grep -q '# Wayland Init' "$initproj/README.md" &&
  grep -q 'demo/wayland-init' "$initproj/README.md"; then
  ok "init rewrites identity and runs harness setup on a Wayland host"
else
  bad "init rewrites identity and runs harness setup on a Wayland host"
  printf '%s\n' "$out"
fi

if out=$(cd "$initproj" && env -u XDG_SESSION_TYPE -u WAYLAND_DISPLAY \
  -u HEADLESS_WAYLAND_AUTOSETUP \
  HOME="$fake_home" PATH="$fake_bin:$PATH" HEADLESS_WAYLAND_CACHE="$work/init-cache-none" \
  GIT_CALLS="$GIT_CALLS" INSTALL_CALLS="$INSTALL_CALLS" REAL_GIT="$REAL_GIT" \
  ./scripts/init-repo.sh --repo demo/wayland-init --title "Wayland Init" 2>&1) &&
  ! grep -q 'Wayland harness' <<<"$out" && [ ! -e "$work/init-cache-none" ]; then
  ok "init skips harness setup off Wayland"
else
  bad "init skips harness setup off Wayland"
  printf '%s\n' "$out"
fi

printf '\n%s passed, %s failed\n' "$pass" "$fail"
[ "$fail" -eq 0 ]
