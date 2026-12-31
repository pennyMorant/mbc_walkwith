from __future__ import annotations

import hashlib
import json
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest.mock import patch

from sermon_studio import speech_model
from sermon_studio.hardware import prepare_card_libraries
from sermon_studio.processing_control import CancellationToken, ProcessingCancelled

prepare_card_libraries()
try:
    import faster_whisper  # noqa: F401
except ModuleNotFoundError:
    faster_whisper = None

MODEL = bytes(range(256)) * 40_000
FILES = {"config.json": b"{}", "vocabulary.json": b"[]", "model.bin": MODEL, "README.md": b"-"}


class Hub(BaseHTTPRequestHandler):
    """Breaks off each answer with the model after 3 MB."""

    asked: list[tuple[str, str | None]] = []
    checksum = ""

    def do_GET(self) -> None:
        if self.path.startswith("/api/"):
            files = [
                {"rfilename": name, "size": len(content)}
                | ({"lfs": {"sha256": self.checksum}} if name == "model.bin" else {})
                for name, content in FILES.items()
            ]
            return self.answer(200, json.dumps({"sha": "abc", "siblings": files}).encode())
        name = self.path.rsplit("/", 1)[1]
        wanted = self.headers.get("Range")
        self.asked.append((name, wanted))
        start = int(wanted.removeprefix("bytes=").rstrip("-")) if wanted else 0
        self.answer(206 if wanted else 200, FILES[name][start:], 3_000_000)

    def answer(self, status: int, content: bytes, most: int = 1 << 30) -> None:
        self.send_response(status)
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content[:most])

    def log_message(self, *_: object) -> None: ...


@unittest.skipIf(faster_whisper is None, "needs faster-whisper")
class SpeechModelTest(unittest.TestCase):
    def setUp(self) -> None:
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.folder = Path(directory.name)
        server = ThreadingHTTPServer(("127.0.0.1", 0), Hub)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        Hub.asked = []
        Hub.checksum = hashlib.sha256(MODEL).hexdigest()
        for change in (
            patch.object(speech_model, "MODELS", self.folder),
            patch.object(speech_model, "_HUB", f"http://127.0.0.1:{server.server_port}"),
            patch("faster_whisper.download_model", side_effect=FileNotFoundError),
            patch("sermon_studio.fetching.time.sleep"),
        ):
            change.start()
            self.addCleanup(change.stop)

    def test_goes_on_where_the_line_broke(self) -> None:
        told: list[int] = []
        found = Path(speech_model.ensure_model("small", CancellationToken(), told.append))
        self.assertEqual((found / "model.bin").read_bytes(), MODEL)
        self.assertFalse((found / "README.md").exists())
        starts = [start for name, start in Hub.asked if name == "model.bin"]
        self.assertEqual(starts[:2], [None, "bytes=3000000-"])
        self.assertEqual((told[0], told), (0, sorted(set(told))))
        # Here now: it asks nobody, and tells of no download.
        Hub.asked.clear()
        again = speech_model.ensure_model("small", CancellationToken(), self.fail)
        self.assertEqual((again, Hub.asked), (str(found), []))

    def test_goes_on_after_it_was_stopped(self) -> None:
        token = CancellationToken()
        with self.assertRaises(ProcessingCancelled):
            speech_model.ensure_model(
                "small", token, lambda percent: token.cancel() if percent > 40 else None
            )
        self.assertIsNone(speech_model.local_model("small"), "half a model is none")
        Hub.asked.clear()
        speech_model.ensure_model("small", CancellationToken())
        self.assertNotIn(("model.bin", None), Hub.asked)

    def test_two_windows_fetch_it_once(self) -> None:
        found: list[str] = []
        windows = [
            threading.Thread(
                target=lambda: found.append(
                    speech_model.ensure_model("small", CancellationToken())
                )
            )
            for _ in range(2)
        ]
        for window in windows:
            window.start()
        for window in windows:
            window.join()
        self.assertEqual(found, [str(self.folder / "small")] * 2)
        self.assertEqual((self.folder / "small/model.bin").read_bytes(), MODEL)
        self.assertEqual(Hub.asked.count(("model.bin", None)), 1)

    def test_a_damaged_model_is_not_used(self) -> None:
        Hub.checksum = "0" * 64
        with self.assertRaisesRegex(RuntimeError, "damaged"):
            speech_model.ensure_model("small", CancellationToken())
        self.assertIsNone(speech_model.local_model("small"))

    def test_says_what_to_do_offline(self) -> None:
        with patch.object(speech_model, "open_address", side_effect=OSError("no route")):
            with self.assertRaisesRegex(RuntimeError, "Check the internet"):
                speech_model.ensure_model("small", CancellationToken())


if __name__ == "__main__":
    unittest.main()
