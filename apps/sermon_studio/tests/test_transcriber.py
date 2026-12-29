from __future__ import annotations

import sys
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from sermon_studio.config import TranscriptionConfig
from sermon_studio.hardware import Hardware
from sermon_studio.transcriber import transcribe_audio

CARD = Hardware("cuda", "float16")
PROCESSOR = Hardware("cpu", "int8", 8)


class TranscriberTest(unittest.TestCase):
    def run_with(self, fails: dict[str, str]) -> tuple[object, list[str], list[str]]:
        used: list[str] = []

        class Model:
            def __init__(self, _name: str, device: str, **_options: object) -> None:
                used.append(device)
                self.device = device

            def transcribe(self, *_args: object, **_options: object):
                def segments():
                    # As with a real card: the work starts when it is read.
                    if self.device in fails:
                        raise RuntimeError(fails[self.device])
                    yield SimpleNamespace(start=0.0, end=2.0, text=" 神爱世人 ")

                return segments(), SimpleNamespace(language="zh")

        log: list[str] = []
        with (
            patch.dict(sys.modules, {"faster_whisper": SimpleNamespace(WhisperModel=Model)}),
            patch("sermon_studio.transcriber.choices", return_value=[CARD, PROCESSOR]),
            patch("sermon_studio.transcriber._read_samples", return_value=[]),
            patch("sermon_studio.transcriber.ensure_model", side_effect=lambda name, _: name),
        ):
            result = transcribe_audio(
                "sound.wav",
                TranscriptionConfig("faster-whisper", "medium", "auto"),
                log=log.append,
            )
        return result, used, log

    def test_uses_the_first_that_works(self) -> None:
        result, used, log = self.run_with({})
        self.assertEqual((result.text, used), ("神爱世人", ["cuda"]))
        self.assertEqual(log, ["Using the graphics card (float16)."])

    def test_goes_on_with_the_next_when_the_card_fails(self) -> None:
        result, used, log = self.run_with({"cuda": "CUDA out of memory"})
        self.assertEqual((result.text, used), ("神爱世人", ["cuda", "cpu"]))
        self.assertIn("That did not work: CUDA out of memory", log)
        self.assertEqual(log[-1], "Using the processor (8 threads).")

    def test_tells_the_reason_when_nothing_works(self) -> None:
        with self.assertRaisesRegex(RuntimeError, "no memory at all"):
            self.run_with({"cuda": "out", "cpu": "no memory at all"})


if __name__ == "__main__":
    unittest.main()
