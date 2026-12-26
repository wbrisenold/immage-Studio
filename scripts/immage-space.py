"""Disk guard and conservative incremental-cache cleanup for the local Immage app."""
import fcntl
import re
import shutil
import subprocess
import sys
import time
from contextlib import ExitStack
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TARGET = Path("app/src-tauri/target")
if (ROOT / "immage-Studio-main/app").is_dir():
    TARGET = "immage-Studio-main" / TARGET
GIB = 1024**3
MAX_BYTES = 12 * GIB
MIN_FREE = 10 * GIB
MAX_AGE = 7 * 86400


def usage(path):
    # Count allocated blocks once, including Cargo's hard-linked executables.
    return int(subprocess.check_output(["du", "-skx", path]).split()[0]) * 1024


def check(root):
    used, free = usage(root), shutil.disk_usage(root).free
    print(f"Checkout {used / GIB:.2f}/{MAX_BYTES / GIB:g} GiB; "
          f"free {free / GIB:.2f} GiB (minimum {MIN_FREE / GIB:g} GiB)")
    if used > MAX_BYTES or free < MIN_FREE:
        raise SystemExit("Disk budget exceeded. Inspect ./bin/tpl disk before rebuilding.")


def stale(root, cache):
    cutoff = time.time() - MAX_AGE
    for path in cache.iterdir():
        if not re.fullmatch(r"\w+-[a-z0-9]{13}", path.name, re.ASCII):
            continue
        if path.is_symlink() or not path.is_dir() or path.stat().st_mtime >= cutoff:
            continue
        relative = path.relative_to(root)
        if subprocess.run(["git", "check-ignore", "-q", "--", relative], cwd=root).returncode:
            continue
        if subprocess.check_output(["git", "ls-files", "--", relative], cwd=root):
            continue
        # A directory's mtime can be old while files inside it are still fresh.
        if any(p.is_symlink() or p.stat().st_mtime >= cutoff for p in path.rglob("*")):
            continue
        yield path


def caches(root, clean=False):
    target = root / TARGET
    if target.resolve() != target or not target.is_dir():
        raise SystemExit("Expected a local, non-symlink Immage target directory.")
    before = usage(target)
    print(f"Rust target: {before / GIB:.2f} GiB")
    with ExitStack() as locks:
        candidates = []
        for profile in ("debug", "release"):
            directory = target / profile
            cache = directory / "incremental"
            if cache.resolve() != cache or not cache.is_dir():
                continue
            if clean:
                # Cargo uses the build lock on newer versions and .cargo-lock on older ones.
                for name in (".cargo-lock", ".cargo-build-lock", ".cargo-artifact-lock"):
                    lock = directory / name
                    if lock.is_symlink():
                        raise SystemExit("Refusing a symlinked Cargo lock.")
                    if not lock.exists() and name != ".cargo-lock":
                        continue
                    stream = locks.enter_context(lock.open("rb"))
                    try:
                        fcntl.flock(stream, fcntl.LOCK_EX | fcntl.LOCK_NB)
                    except BlockingIOError:
                        raise SystemExit("Cargo is busy; no caches removed.") from None
            candidates.extend(stale(root, cache))
        for path in candidates:
            print(f"{usage(path) / 1024**2:.1f} MiB  {path.relative_to(root)}")
            if clean:
                shutil.rmtree(path)
    if clean:
        print(f"Reclaimed {(before - usage(target)) / 1024**2:.1f} MiB")
    else:
        print(f"{len(candidates)} stale incremental caches. Nothing deleted.")


if __name__ == "__main__":
    action = sys.argv[1]
    if action == "report":
        caches(ROOT)
    elif action == "clean":
        caches(ROOT, clean=True)
    elif action != "check":
        raise SystemExit("Expected report, check or clean.")
    check(ROOT)
