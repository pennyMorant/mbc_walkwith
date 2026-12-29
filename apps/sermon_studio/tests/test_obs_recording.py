from __future__ import annotations

import os
import shutil
import subprocess
import tempfile
import threading
import time
import unittest
from pathlib import Path

try:
    import numpy
except ModuleNotFoundError:  # Comes with faster-whisper.
    numpy = None

from sermon_studio import obs_recording
from sermon_studio.config import AppConfig, AudioConfig, PathsConfig, TranscriptionConfig
from sermon_studio.models import MediaRange, TranscriptSegment
from sermon_studio.obs_recording import Heard, heard_file, kept_transcript, running_recording
from sermon_studio.processing_control import CancellationToken, ProcessingCancelled


def config_in(folder: str | Path, model: str = "small") -> AppConfig:
    return AppConfig(
        paths=PathsConfig(work_dir=str(folder)),
        audio=AudioConfig(),
        transcription=TranscriptionConfig(provider="faster-whisper", model=model),
    )


class ObsRecordingTest(unittest.TestCase):
    def setUp(self) -> None:
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name)

    def test_only_a_file_written_now_is_a_running_recording(self) -> None:
        now = time.time()
        for name, age in [("last.mkv", 600), ("now.mkv", 1), ("notes.txt", 0)]:
            (self.root / name).write_bytes(b"x")
            os.utime(self.root / name, (now - age, now - age))
        self.assertEqual(running_recording(self.root, now), self.root / "now.mkv")
        self.assertIsNone(running_recording(self.root, now + 60))
        self.assertIsNone(running_recording(self.root / "none", now))

    def test_cuts_the_sermon_out_of_what_was_heard(self) -> None:
        recording = self.root / "service.mkv"
        config = config_in(self.root)
        segments = [
            TranscriptSegment(10, 12, "welcome"),
            TranscriptSegment(99, 103, "first"),
            TranscriptSegment(150, 160, "second"),
            TranscriptSegment(250, 252, "goodbye"),
        ]
        Heard(heard_file(self.root, recording), "small", None, 300.0, segments).save()
        # OBS can turn the .mkv into an .mp4 when it is done.
        found = kept_transcript(config, self.root / "service.mp4", MediaRange(100, 200), 400)
        assert found
        self.assertEqual(found.text, "first\nsecond")
        self.assertEqual(
            [(item.start_seconds, item.end_seconds) for item in found.segments],
            [(0, 3), (50, 60)],
        )
        # Not heard so far, with another model, or not at all.
        self.assertIsNone(kept_transcript(config, recording, MediaRange(100, 400), 400))
        other = config_in(self.root, "medium")
        self.assertIsNone(kept_transcript(other, recording, MediaRange(100, 200), 400))
        self.assertIsNone(
            kept_transcript(config, self.root / "b.mkv", MediaRange(0, 9), 400)
        )

    def test_another_file_of_the_same_name_is_not_what_was_heard(self) -> None:
        recording = self.root / "service.mkv"
        heard = Heard(
            heard_file(self.root, recording), "small", None, 300.0,
            [TranscriptSegment(10, 12, "welcome")], whole=True,
        )
        heard.save()

        def text(duration: float) -> bool:
            part = MediaRange(0, min(duration, 60))
            return kept_transcript(config_in(self.root), recording, part, duration) is not None

        self.assertEqual([text(at) for at in (298, 303, 60, 900)], [True, True, False, False])

    @unittest.skipIf(numpy is None or not shutil.which("ffmpeg"), "needs numpy and FFmpeg")
    def test_hears_all_of_a_recording_that_grows(self) -> None:
        for name, options in [
            ("a.mkv", []),
            ("b.mp4", ["-movflags", "frag_keyframe+empty_moov"]),
            # Readable only when it is complete.
            ("c.mp4", []),
        ]:
            with self.subTest(name=name, options=options):
                whole = self.root / f"whole_{name}"
                subprocess.run(
                    ["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "sine=duration=150",
                     "-c:a", "aac", *options, str(whole)],
                    check=True,
                )
                growing = self.root / name
                content = whole.read_bytes()
                growing.write_bytes(content[:2000])

                def grow() -> None:
                    with growing.open("ab") as file:
                        for start in range(2000, len(content), 200_000):
                            time.sleep(0.1)
                            file.write(content[start : start + 200_000])
                            file.flush()

                writer = threading.Thread(target=grow)
                writer.start()
                times: list[float] = []
                heard = obs_recording.follow(
                    growing,
                    config_in(self.root),
                    lambda samples: [TranscriptSegment(0, len(samples) / 16_000, "x")],
                    lambda samples, _: [(0, len(samples) / 16_000 - 1)],
                    lambda seconds, _: times.append(seconds),
                    CancellationToken(),
                    ended_after=1.0,
                )
                writer.join()
                self.assertAlmostEqual(heard.until, 150, delta=0.2)
                self.assertTrue(heard.whole)
                self.assertGreaterEqual(len(times), 1)
                # One piece follows on the other.
                for before, after in zip(heard.segments, heard.segments[1:]):
                    self.assertAlmostEqual(before.end_seconds, after.start_seconds)
                self.assertTrue(heard_file(self.root, growing).is_file())

    @unittest.skipIf(numpy is None or not shutil.which("ffmpeg"), "needs numpy and FFmpeg")
    def test_a_recording_without_sound_is_not_called_done(self) -> None:
        recording = self.root / "silent.mkv"
        subprocess.run(
            ["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "testsrc=duration=1", str(recording)],
            check=True,
        )
        with self.assertRaisesRegex(RuntimeError, "no sound"):
            obs_recording.follow(
                recording, config_in(self.root), lambda _: [], lambda *_: [],
                lambda *_: None, CancellationToken(), ended_after=0.5,
            )
        self.assertFalse(heard_file(self.root, recording).exists())

    def test_stops_waiting_when_told_to(self) -> None:
        token = CancellationToken()
        threading.Timer(0.2, token.cancel).start()
        with self.assertRaises(ProcessingCancelled):
            obs_recording.wait_for_recording(self.root, token)


if __name__ == "__main__":
    unittest.main()
