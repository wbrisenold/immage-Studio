# Cleanup

## Immage on this host

With local commands configured, `./bin/tpl open` builds and launches Immage.
`./bin/tpl run` launches the last local build without compiling.

- `./bin/tpl disk` reports the checkout, Rust target, free disk space and
  eligible incremental caches. It deletes nothing.
- `./bin/tpl check` and the build commands enforce a **12 GiB checkout
  budget** and **10 GiB minimum free**. Builds check before and after running.
  These checks cannot interrupt a growing build or govern direct Cargo or npm
  commands. A failed check leaves the existing files intact.
- After builds stop, review the report and run `./bin/tpl clean --stale`.
  This removes only Git-ignored Cargo incremental directories under the app's
  debug and release targets with no changes for seven days. It checks Cargo
  locks and skips symlinks and directories containing tracked files. If space
  is still low, inspect the report before making further changes.
- Keep the app binary, engine, dependencies, photos, models and runtime data.
  The app's `build/` includes runtime data; never clear it wholesale.
  Template tests and demos omit the nested app and local settings using
  `scripts/template-excludes`, so they do not duplicate the build in `/tmp`.

Run `./bin/tpl check-disk` for the storage gate alone. CI runs it as part of
`./bin/tpl check`. The tests simulate oversized builds in a disposable Git
fixture, including growth between compilation and launch. They run even when
the local Immage folder is absent. Actual disk limits apply when it is present.
The guard and cleanup live in `scripts/immage-space.py`.

## Safe routine (default)

`./bin/tpl clean` removes only ignored build output, and only inside a Git
checkout, where "ignored" can be confirmed: `target/`, `dist/`,
`build/`, `out/` and similar, each confirmed ignored by Git first.

`scripts/cleanup.sh --report` lists candidate directories with sizes and says
which are protected.

## Explicitly authorized

`scripts/cleanup.sh --apply <path>` deletes one named path after printing it.
There is no recursive sweep of the home directory.

## Protected, never removed by routine cleanup

`AGENTS.md`, `GLOSSARY.md`, skill directories and `SKILL.md` files, ADRs,
approved specs, `docs/automation/progress.md`, lockfiles, active dependency
directories, warm build caches, current binaries, uncommitted work, user files.

## Record

Report reclaimed space when measurable (`du -sh` before and after). Do not run
cleanup during a download or a build.

## RepoClean

`repoclean --path . --report --findings` lists candidates with reasons. Read the
report; do not pass `--confirm` in this repository. Apply only changes you have
verified are ignored by Git and are not warm caches. If RepoClean reports every
file as untracked, check `git config --get extensions.worktreeConfig`; its Go
Git reader cannot open a checkout with that option set.
