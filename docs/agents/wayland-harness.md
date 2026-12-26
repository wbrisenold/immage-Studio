# Headless Wayland UI harness

On a Wayland host, the built app can run inside an isolated headless
[Sway](https://swaywm.org/) compositor with virtual pointer and keyboard
input. Agents can screenshot and drive the UI without moving the host cursor,
stealing focus or switching workspaces.

The runner is pinned from
[tidynest/headless-wayland-harness](https://github.com/tidynest/headless-wayland-harness)
under `tools/headless-wayland-harness/`; see its `README.md` for the pin and
licence.

## Setup

`scripts/init-repo.sh` runs setup automatically when the host is on Wayland.
It is safe to run again: a ready cache is reused. Run it directly when needed:

```bash
./bin/tpl headless setup
./bin/tpl headless check
```

Setup fetches the pinned commit into
`tools/headless-wayland-harness/.cache/upstream/` (ignored by Git), runs the
upstream `install.sh`, builds `build/vp` and links `hgui` into `~/.local/bin`.
It needs `gcc`, `pkg-config`, `wayland` client headers and `wayland-scanner`,
`sway`, `grim`, `wtype`, `python3` and `git`. On a non-Wayland host, setup
exits 2 with a skip message and init continues. Set
`HEADLESS_WAYLAND_AUTOSETUP=0` to skip the automatic setup in init.

## Drive the built app

```bash
./bin/tpl open --headless
./bin/tpl headless shot /tmp/frame.png
./bin/tpl headless click 640 400
./bin/tpl headless type "hello"
./bin/tpl headless key Return
./bin/tpl headless status
./bin/tpl headless stop
```

`./bin/tpl open --headless` warm-builds and then launches `RUN_CMD` from
`config/project.env` inside the sandbox. `./bin/tpl headless open -r 1440x900`
starts it at another size. `./bin/tpl headless <command>` forwards `shot`,
`shot-region`, `move`, `click`, `down`, `up`, `drag`, `scroll`, `key`, `tab`,
`type`, `status` and `stop` to `hgui`.

The sandbox keeps one persistent virtual pointer and one virtual keyboard
alive, so the seat advertises capabilities `3` (pointer and keyboard). A
headless seat without them binds no input devices and injected events are
dropped. `./bin/tpl headless status` prints the sandbox `WAYLAND_DISPLAY`,
`seat-caps` and pids; logs are in `$XDG_RUNTIME_DIR/hgui/`.

## Safety

- Drive only the sandbox. Never run host cursor, keyboard or screenshot tools
  for UI verification.
- One sandbox runs at a time. `open` stops the previous sandbox first.
- The pinned cache is validated against `PIN`, clean status and the MIT
  licence. A moved commit, local edit or bad licence fails closed.
- On a non-Wayland host, init skips setup; the normal launch path is
  unchanged.
