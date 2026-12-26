"""Exercise the disk guard and cleanup only in a disposable Git fixture."""
import fcntl
import io
import os
import runpy
import shutil
import subprocess
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
space = runpy.run_path(str(ROOT / "scripts/immage-space.py"))


class SpaceTest(unittest.TestCase):
    def setUp(self):
        output = redirect_stdout(io.StringIO())
        output.__enter__()
        self.addCleanup(output.__exit__, None, None, None)
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        subprocess.run(["git", "init", "-q", self.root], check=True)
        self.debug = self.root / space["TARGET"] / "debug"
        self.cache = self.debug / "incremental"
        self.cache.mkdir(parents=True)
        self.debug.parent.parent.joinpath("Cargo.toml").touch()
        (self.root / ".gitignore").write_text("target/\n")
        (self.debug / ".cargo-lock").touch()

    def test_launcher_stops_before_build_and_after_growth(self):
        for name in ("bin", "scripts", "config"):
            (self.root / name).mkdir()
        for file in ("bin/tpl", "scripts/immage-space.py"):
            shutil.copy2(ROOT / file, self.root / file)
        (self.root / "config/project.env").write_text("BUILD_CMD='touch built'\n")
        launch = self.root / "scripts/launch.sh"
        launch.write_text("#!/bin/sh\ntouch launched\n")
        launch.chmod(0o755)
        # Simulate allocated space without writing gigabytes to the test machine.
        du = self.root / "bin/du"
        du.write_text("#!/bin/sh\nif [ -e built ] || [ -e oversized ]; then echo 12582913; else echo 1; fi\n")
        du.chmod(0o755)
        env = dict(os.environ, PATH=f"{self.root}/bin:{os.environ['PATH']}")

        def rejected(command):
            result = subprocess.run(["./bin/tpl", command], cwd=self.root, env=env,
                                    text=True, capture_output=True)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("Disk budget exceeded", result.stderr)
            self.assertFalse((self.root / "launched").exists())

        oversized = self.root / "oversized"
        oversized.touch()
        for command in ("build", "open", "check", "check-disk"):
            rejected(command)
            self.assertFalse((self.root / "built").exists())
        oversized.unlink()
        if shutil.disk_usage(self.root).free >= space["MIN_FREE"]:
            rejected("open")
            self.assertTrue((self.root / "built").exists())

    def test_budget_boundaries(self):
        with patch("subprocess.check_output", return_value=b"12582912 ."), \
             patch("shutil.disk_usage") as disk:
            disk.return_value.free = 10 * 1024**3
            space["check"](self.root)
            disk.return_value.free -= 1
            with self.assertRaises(SystemExit):
                space["check"](self.root)
            disk.return_value.free += 1
            with patch("subprocess.check_output", return_value=b"12582913 ."), \
                 self.assertRaises(SystemExit):
                space["check"](self.root)

    def test_template_copy_excludes_local_app(self):
        (self.root / "config").mkdir()
        (self.root / "config/project.env").touch()
        listing = subprocess.check_output(
            ["tar", "-C", self.root, "-X", ROOT / "scripts/template-excludes", "-cf", "-", "."]
        )
        names = subprocess.check_output(["tar", "-tf", "-"], input=listing)
        self.assertIn(b"./.gitignore", names)
        self.assertNotIn(b"immage-Studio-main", names)
        self.assertNotIn(b"project.env", names)

    def test_only_old_ignored_cache_is_removable(self):
        old, fresh, tracked, link = [
            self.cache / f"{name}-123456789abcd" for name in ("old", "fresh", "tracked", "link")
        ]
        for folder in (old, fresh, tracked):
            folder.mkdir()
            data = folder / "query-cache.bin"
            data.write_text("fixture")
            if folder != fresh:
                os.utime(data, (1, 1))
            os.utime(folder, (1, 1))
        subprocess.run(["git", "add", "-f", tracked], cwd=self.root, check=True)
        link.symlink_to(self.root)
        binary = self.debug / "immage"
        binary.touch()
        space["caches"](self.root)
        self.assertTrue(old.exists())
        with (self.debug / ".cargo-build-lock").open("w") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            with self.assertRaises(SystemExit):
                space["caches"](self.root, clean=True)
            self.assertTrue(old.exists())
        space["caches"](self.root, clean=True)
        self.assertFalse(old.exists())
        for path in (fresh, tracked, link, binary):
            self.assertTrue(path.exists())


if __name__ == "__main__":
    unittest.main()
