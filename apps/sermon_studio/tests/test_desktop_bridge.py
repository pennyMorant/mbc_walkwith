from __future__ import annotations

import io
import json
import os
import subprocess
import sys
import tempfile
import unittest
import wave
from contextlib import redirect_stdout
from pathlib import Path
from unittest.mock import patch

from sermon_studio import desktop_bridge
from sermon_studio.config import (
    AppConfig,
    AudioConfig,
    PathsConfig,
    TranscriptionConfig,
)
from sermon_studio.processing_control import ProcessingCancelled
from sermon_studio.transcriber import _read_samples


def _config(work_dir: str) -> AppConfig:
    return AppConfig(
        PathsConfig(work_dir),
        AudioConfig(),
        TranscriptionConfig("faster-whisper-cpu", "medium", language="zh"),
    )


def _process(work_dir: str, run: object) -> tuple[int, list[dict[str, object]]]:
    output = io.StringIO()
    with (
        patch.object(desktop_bridge, "process_media", run),
        patch.object(desktop_bridge, "ensure_model"),
        patch.object(desktop_bridge, "_cancel_when_input_closes"),
        redirect_stdout(output),
    ):
        code = desktop_bridge.process(
            _config(work_dir), "sunday.mp4", None, 0, None, "large-v3", None
        )
    return code, [json.loads(line) for line in output.getvalue().splitlines()]


class DesktopBridgeTest(unittest.TestCase):
    def test_the_text_tells_the_language_of_a_sermon(self) -> None:
        for detected, text, wanted in [
            ("en", "Good morning. 今天我们来看以弗所书第二章", "zh-Hans"),
            (None, "Grace and peace to all of you this morning.", "en"),
            ("es", "Gracia y paz a todos ustedes, señores.", "es"),
            (None, "", "zh-Hans"),
        ]:
            self.assertEqual(desktop_bridge._locale(detected, text), wanted)

    def test_a_run_uses_the_chosen_model_and_ends_in_one_answer(self) -> None:
        def failing(config: AppConfig, *_: object, **options: object) -> None:
            self.assertEqual(config.transcription.model, "large-v3")
            self.assertIsNone(config.transcription.language)
            options["progress"](15)  # type: ignore[operator]
            raise RuntimeError("No audio.")

        with tempfile.TemporaryDirectory() as folder:
            code, events = _process(folder, failing)
        self.assertEqual(code, 1)
        self.assertEqual(
            events,
            [
                {"event": "progress", "value": 15},
                {"event": "failed", "detail": "No audio."},
            ],
        )

    def test_a_cancelled_run_says_so(self) -> None:
        with tempfile.TemporaryDirectory() as folder, patch.object(
            desktop_bridge, "process_media", side_effect=ProcessingCancelled
        ) as run:
            self.assertEqual(_process(folder, run), (1, [{"event": "cancelled"}]))

    def test_a_reviewed_transcript_keeps_its_model_and_language(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            info = {"transcription": {"source": "faster_whisper:medium", "language": "zh"}}
            Path(folder, "processing_info.json").write_text(json.dumps(info))
            reviewed = io.TextIOWrapper(io.BytesIO("神爱世人".encode()))
            with patch.object(sys, "stdin", reviewed), redirect_stdout(io.StringIO()):
                code = desktop_bridge.save_transcript(_config(folder), "sunday.mp4", folder)
            self.assertEqual(code, 0)
            self.assertEqual(
                Path(folder, "transcript.txt").read_text(encoding="utf-8"), "神爱世人\n"
            )
            markdown = Path(folder, "transcript.md").read_text(encoding="utf-8")
            self.assertIn("faster_whisper:medium", markdown)

    def test_closing_the_input_cancels_and_lets_python_exit(self) -> None:
        program = (
            "import time\n"
            "from sermon_studio.desktop_bridge import _cancel_when_input_closes\n"
            "from sermon_studio.processing_control import CancellationToken\n"
            "token = CancellationToken()\n"
            "_cancel_when_input_closes(token)\n"
            "print('ready', flush=True)\n"
            "while not token.is_cancelled: time.sleep(0.01)\n"
        )
        process = subprocess.Popen(
            [sys.executable, "-c", program],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            env={**os.environ, "PYTHONPATH": str(Path(__file__).parents[1])},
        )
        assert process.stdin and process.stdout
        self.assertEqual(process.stdout.readline(), b"ready\n")
        self.assertIsNone(process.poll())
        process.stdin.close()
        self.assertEqual(process.wait(timeout=10), 0)
        process.stdout.close()

    def test_whisper_gets_the_samples_of_the_wav(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder, "speech.wav")
            with wave.open(str(path), "wb") as audio:
                audio.setnchannels(1)
                audio.setsampwidth(2)
                audio.setframerate(16000)
                audio.writeframes(b"\x00\x40\x00\xc0")
            self.assertEqual(_read_samples(path).tolist(), [0.5, -0.5])


if __name__ == "__main__":
    unittest.main()
