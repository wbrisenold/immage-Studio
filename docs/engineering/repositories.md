# Repository registry

Canonical checkouts on this machine. One per repository. Do not clone a second
copy; update this table when a repository is added, moved or archived.

| Repository | Kind | Purpose | Remote | Canonical path | Entry points |
| --- | --- | --- | --- | --- | --- |
| immage-Studio | managed | Folder-based RAW photo editor with AgX camera detail matching | github.com/wbrisenold/immage-Studio | `.` | `./bin/tpl check` |

Kinds: **managed** (we develop it), **reference** (read-only research),
**shared** (consumed by several projects).

## Adding a repository

```bash
git -C <path> remote -v          # confirm the remote
git -C <path> status --short     # confirm clean or known work
```

Then add one row. Reference repositories stay read-only.
