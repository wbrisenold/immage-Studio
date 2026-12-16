# headless-wayland-harness (pinned fetch)

A pinned runner for
[tidynest/headless-wayland-harness](https://github.com/tidynest/headless-wayland-harness).
On a Wayland host it runs the built app inside an isolated headless Sway
compositor with a persistent virtual pointer and virtual keyboard. The host
cursor, focus and workspaces stay untouched.

The pin, source and licence are in `PIN` and `LICENSE`. The upstream checkout
is fetched at the pinned commit on first setup into
`tools/headless-wayland-harness/.cache/upstream/`, which Git ignores. It is
not an agent skill: no skill loader reads it. Setup runs the upstream
`install.sh` to build `build/vp` and link `hgui` into `~/.local/bin`.

## Prerequisites

`gcc`, `pkg-config`, `wayland` client headers and `wayland-scanner`, `sway`,
`grim`, `wtype`, `python3` and `git`:

```bash
# Arch
sudo pacman -S --needed gcc pkgconf wayland sway grim wtype python git
# Debian / Ubuntu
sudo apt install gcc pkg-config libwayland-dev wayland-protocols sway grim wtype python3 git
# Fedora
sudo dnf install gcc pkgconf-pkg-config wayland-devel sway grim wtype python3 git
```

Setup refuses to run when neither `XDG_SESSION_TYPE=wayland` nor
`WAYLAND_DISPLAY` is set.

## Run

```bash
./bin/tpl headless setup              # fetch, build vp, link ~/.local/bin/hgui
./bin/tpl headless check              # host, deps, pin, cache and install state
./bin/tpl open --headless             # warm build, then run RUN_CMD in the sandbox
./bin/tpl headless open -r 1440x900   # launch RUN_CMD at a custom resolution
./bin/tpl headless shot /tmp/frame.png
./bin/tpl headless click 640 400
./bin/tpl headless drag 248 400 600 400
./bin/tpl headless scroll 200
./bin/tpl headless key Return
./bin/tpl headless tab 5
./bin/tpl headless type "hello"
./bin/tpl headless status             # WAYLAND_DISPLAY, seat-caps and pids
./bin/tpl headless stop
```

`./bin/tpl open --headless` reads `RUN_CMD` from `config/project.env` and
starts it inside the sandbox. Coordinates are output pixels from the top-left
corner of the sandbox. `seat-caps=3` means the seat has both pointer and
keyboard capability. `init-repo.sh` runs `setup` automatically on a Wayland
session and is idempotent.

## Failure

Running setup off Wayland, missing dependencies, a moved upstream commit, a
bad licence or local edits in the cached checkout exit 2 with a clear message.
A failed fetch leaves no cache. `open` exits 2 when `RUN_CMD` is empty or the
harness is not installed. Logs live in `$XDG_RUNTIME_DIR/hgui/`.

## Update the pin

Change `PIN` to the new upstream commit, replace `LICENSE` if the upstream
licence changed, remove `tools/headless-wayland-harness/.cache/` and run
setup. Tests use an offline fixture and never fetch upstream.
