#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
"""Build AgX's read-only table from the original Cullen Kelly Color Referent LUT."""
import hashlib
import os
from pathlib import Path
import sys
from urllib.request import urlopen

NAME = "Referent_LogC3_to_Rec709.cube"
SHA = "a20ca07a6d19e64957f713fa643b9d1c170bbf5ca05fca5eab1c4db94d35d549"
URL = ("https://raw.githubusercontent.com/wbrisenold/DarkNegs/"
       "a4fd7e97e38aabe2ee1304c4ae1968e169258a1c/data/luts/referent/" + NAME)


def generate(output):
    cached = output.with_name(NAME)
    source = Path(os.environ.get("IMMAGE_REFERENT_LUT", cached))
    if source == cached and not cached.exists():
        with urlopen(URL, timeout=45) as response:
            data = response.read(2_000_000)
    else:
        data = source.read_bytes()
    if hashlib.sha256(data).hexdigest() != SHA:
        raise SystemExit(f"Unexpected Referent LUT. Set IMMAGE_REFERENT_LUT to the original {NAME}.")
    rows = [line.split() for line in data.decode("ascii").splitlines() if line[:1].isdigit()]
    if len(rows) != 33**3 or any(len(row) != 3 for row in rows):
        raise SystemExit("Expected a 33³ Referent cube.")
    if not cached.exists():
        cached.write_bytes(data)
    with output.open("w", encoding="ascii") as out:
        for row in rows:
            out.write("{" + ",".join(value + "f" for value in row) + "},\n")


if __name__ == "__main__":
    generate(Path(sys.argv[1]))
