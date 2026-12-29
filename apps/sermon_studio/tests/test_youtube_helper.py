from __future__ import annotations

import os
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

from sermon_studio import youtube_helper
from sermon_studio.processing_control import CancellationToken


class YoutubeHelperTest(unittest.TestCase):
    def setUp(self) -> None:
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.log: list[str] = []
        for change in (
            patch.object(youtube_helper, "TOOLS", Path(directory.name)),
            patch.object(youtube_helper.sys, "platform", "darwin"),
            patch.object(youtube_helper.platform, "machine", lambda: "arm64"),
        ):
            change.start()
            self.addCleanup(change.stop)

    def runtimes(self) -> dict[str, dict[str, str]]:
        return youtube_helper.javascript_runtimes(self.log.append, CancellationToken())

    def test_takes_what_is_installed_where_there_is_no_package(self) -> None:
        with (
            patch.object(youtube_helper.sys, "platform", "linux"),
            patch.object(youtube_helper, "fetch_file", side_effect=AssertionError),
        ):
            self.assertIn("node", self.runtimes())

    def test_fetches_deno_once(self) -> None:
        def fetch(_address: str, target: Path, *_: object) -> None:
            with zipfile.ZipFile(target, "w") as archive:
                archive.writestr("deno-2/deno.py", "no")
                archive.writestr("deno-2.data/scripts/deno", "program")

        with patch.object(youtube_helper, "fetch_file", side_effect=fetch) as fetched:
            path = self.runtimes()["deno"]["path"]
            self.assertEqual(self.runtimes()["deno"]["path"], path)
        self.assertEqual((Path(path).read_text(), fetched.call_count), ("program", 1))
        self.assertTrue(os.access(path, os.X_OK))
        self.assertEqual(len(self.log), 1)

    def test_says_what_to_do_offline(self) -> None:
        with (
            patch.object(youtube_helper, "fetch_file", side_effect=OSError("no route")),
            self.assertRaisesRegex(RuntimeError, "Check the internet"),
        ):
            self.runtimes()


if __name__ == "__main__":
    unittest.main()
