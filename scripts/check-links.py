#!/usr/bin/env python3
"""Check relative Markdown links resolve. Skips URLs, anchors and code fences."""
from __future__ import annotations

import re
import subprocess
import sys
from pathlib import Path

LINK = re.compile(r"\[[^\]]*\]\(([^)\s]+)\)")
IGNORE_PREFIXES = ("http://", "https://", "mailto:", "tel:", "#")


def markdown_files(root: Path):
    names = subprocess.check_output(
        ["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", "*.md"], cwd=root
    )
    for name in names.decode(errors="surrogateescape").split("\0"):
        path = root / name
        if not name or not path.is_file():
            continue
        parts = set(path.parts)
        if parts & {".git", ".cache", "node_modules", ".venv", "target"}:
            continue
        if ".agents" in path.parts:
            continue  # installed and custom skills keep their own links
        if path.relative_to(root).parts[:3] == ("tools", "last30days", "upstream"):
            continue  # the pinned upstream copy keeps its own links
        yield path


def missing_links(root: Path) -> list[str]:
    bad: list[str] = []
    for path in markdown_files(root):
        text = path.read_text(encoding="utf-8", errors="replace")
        text = re.sub(r"```.*?```", "", text, flags=re.S)
        text = re.sub(r"`[^`\n]+`", "", text)
        for target in LINK.findall(text):
            if target.startswith(IGNORE_PREFIXES) or "{{" in target:
                continue
            clean = target.split("#", 1)[0].split("?", 1)[0]
            if not clean:
                continue
            base = path.parent
            if clean.startswith("/"):
                base = root
                for parent in path.parents:
                    if parent == root:
                        break
                    if (parent / ".gitmodules").is_file() or (parent / ".git").exists():
                        base = parent
                        break
                    if (parent / ".gitattributes").is_file() and (parent / ".github").is_dir():
                        base = parent
                        break
                clean = clean.lstrip("/")
            resolved = (base / clean).resolve()
            if not resolved.exists():
                bad.append(f"{path.relative_to(root)} -> {target}")
    return bad


def main() -> int:
    root = Path(__file__).resolve().parent.parent
    bad = missing_links(root)
    if bad:
        print("broken relative links:")
        for line in bad:
            print(f"  {line}")
        return 1
    print("relative links resolve")
    return 0


if __name__ == "__main__":
    sys.exit(main())
