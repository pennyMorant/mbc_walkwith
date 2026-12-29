"""Transcribes a recording while OBS still writes it, so that the text is ready
when the stream ends.

It only reads the file OBS records on this computer: nothing here can disturb
the stream. What was heard is kept by its time in the recording. Choosing where
the sermon starts and ends then only cuts it out.
"""

from __future__ import annotations

import hashlib
import json
import queue
import subprocess
import sys
import threading
import time
from dataclasses import dataclass, replace
from pathlib import Path
from typing import Any, Callable, Iterable

from .config import AppConfig, TranscriptionConfig
from .fetching import size_of
from .models import MediaRange, TranscriptPayload, TranscriptSegment
from .processing_control import CancellationToken

RATE = 16_000
_KINDS = {".mkv", ".mp4", ".mov", ".flv", ".ts", ".m4a"}
# OBS writes all the time; a file as old as this is not being recorded.
_FRESH = 15.0
# Not written to for so long, the recording is over.
_ENDED = 30.0
_LOOK = 1.0
# Heard at once, in seconds: enough to understand, and little work each minute.
_BLOCK = 60.0
_PAUSE = 0.5
_FORMAT = 2

Hear = Callable[[Any], list[TranscriptSegment]]
Speech = Callable[[Any, float], list[tuple[float, float]]]


@dataclass
class Heard:
    """The text of a recording up to a time."""

    path: Path
    model: str
    language: str | None
    until: float
    segments: list[TranscriptSegment]
    # Heard to its end.
    whole: bool = False

    def save(self) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        temporary = self.path.with_suffix(".tmp")
        content = {
            "format": _FORMAT,
            "model": self.model,
            "language": self.language,
            "until": round(self.until, 3),
            "whole": self.whole,
            "segments": [
                [round(item.start_seconds, 3), round(item.end_seconds, 3), item.text]
                for item in self.segments
            ],
        }
        temporary.write_text(json.dumps(content, ensure_ascii=False), encoding="utf-8")
        temporary.replace(self.path)


def heard_file(work_dir: str | Path, recording: Path) -> Path:
    # Without its ending: OBS can turn the .mkv into an .mp4 afterwards.
    name = str(recording.expanduser().resolve().with_suffix(""))
    mark = hashlib.sha256(name.encode()).hexdigest()[:16]
    return Path(work_dir).expanduser().resolve() / "with_obs" / f"{mark}.json"


def kept_transcript(
    config: AppConfig, recording: Path, part: MediaRange, duration: float
) -> TranscriptPayload | None:
    """What was heard during the stream, when it covers this part. `duration`
    is that of the recording: another file can have the same name."""
    wanted = config.transcription
    try:
        kept = json.loads(
            heard_file(config.paths.work_dir, recording).read_text(encoding="utf-8")
        )
        same = (kept["format"], kept["model"], kept["language"]) == (
            _FORMAT, wanted.model, wanted.language,
        )
        after = duration - kept["until"]
        if not same or after < -5 or (kept["whole"] and after > 5):
            return None
        if not kept["whole"] and kept["until"] + 2 < part.end_seconds:
            return None
        segments = [
            TranscriptSegment(
                max(0.0, start - part.start_seconds),
                min(part.duration_seconds, end - part.start_seconds),
                text,
            )
            for start, end, text in kept["segments"]
            if part.start_seconds <= (start + end) / 2 <= part.end_seconds
        ]
    except (OSError, ValueError, KeyError, TypeError):
        return None
    if not segments:
        return None
    return TranscriptPayload(
        text="\n".join(item.text for item in segments),
        source=f"faster_whisper:{wanted.model}",
        language=wanted.language,
        segments=segments,
    )


def usual_folder() -> str:
    """Where OBS records unless it is told otherwise."""
    folder = Path.home() / ("Movies" if sys.platform == "darwin" else "Videos")
    return str(folder) if folder.is_dir() else ""


def running_recording(folder: Path, now: float) -> Path | None:
    """The recording OBS writes to now."""
    found: list[tuple[float, Path]] = []
    try:
        files = list(folder.iterdir())
    except OSError:
        return None
    for file in files:
        if file.suffix.lower() not in _KINDS or file.name.startswith("."):
            continue
        try:
            state = file.stat()
        except OSError:
            continue
        if state.st_size > 0 and now - state.st_mtime < _FRESH:
            found.append((state.st_mtime, file))
    return max(found)[1] if found else None


def wait_for_recording(folder: Path, cancellation: CancellationToken) -> Path:
    """A file that grows: one just copied here is not being recorded."""
    while True:
        cancellation.raise_if_cancelled()
        if file := running_recording(folder, time.time()):
            size = size_of(file)
            _pause(2 * _LOOK, cancellation)
            if size_of(file) > size > 0:
                return file
        else:
            _pause(_LOOK, cancellation)


def follow(
    recording: Path,
    config: AppConfig,
    hear: Hear,
    speech: Speech,
    tell: Callable[[float, str], None],
    cancellation: CancellationToken,
    ended_after: float = _ENDED,
) -> Heard:
    """Hears a recording until it is over; `tell` gets the time and new text."""
    import numpy

    wanted: TranscriptionConfig = config.transcription
    kept = Heard(
        heard_file(config.paths.work_dir, recording), wanted.model, wanted.language, 0.0, []
    )
    waiting = numpy.zeros(0, numpy.float32)

    def take(count: int) -> None:
        nonlocal waiting
        samples, waiting = waiting[:count], waiting[count:]
        found = [
            replace(
                item,
                start_seconds=item.start_seconds + kept.until,
                end_seconds=item.end_seconds + kept.until,
            )
            for item in (hear(samples) if speech(samples, _PAUSE) else [])
        ]
        kept.segments += found
        kept.until += count / RATE
        # Each time: what was heard outlives this program.
        kept.save()
        tell(kept.until, "\n".join(item.text for item in found))

    for sound in _sound_of(recording, config.paths.ffmpeg_bin, cancellation, ended_after):
        waiting = numpy.concatenate([waiting, sound])
        while len(waiting) >= _BLOCK * RATE:
            cancellation.raise_if_cancelled()
            take(_cut(waiting, speech))
    cancellation.raise_if_cancelled()
    if len(waiting):
        take(len(waiting))
    if not kept.until:
        raise RuntimeError(f"{recording.name} has no sound that could be read.")
    kept.whole = True
    kept.save()
    return kept


def _cut(block: Any, speech: Speech) -> int:
    """In the last pause of its second half, so that no word is split."""
    length = len(block) / RATE
    parts = speech(block, _PAUSE)
    if not parts:
        return len(block)
    edges = [(before[1], after[0]) for before, after in zip(parts, parts[1:])]
    if length - parts[-1][1] >= _PAUSE:
        edges.append((parts[-1][1], length))
    pauses = [(start + end) / 2 for start, end in edges if start >= length / 2]
    return int(pauses[-1] * RATE) if pauses else len(block)


def _sound_of(
    recording: Path, ffmpeg: str, cancellation: CancellationToken, ended_after: float
) -> Iterable[Any]:
    """The sound as it is written, 16 kHz mono."""
    import numpy

    command = [
        ffmpeg, "-v", "error", "-i", "pipe:0", "-map", "0:a:0", "-ac", "1",
        "-ar", str(RATE), "-f", "f32le", "pipe:1",
    ]
    got = False
    for data in _decoded(command, recording, cancellation, ended_after):
        got = True
        yield numpy.frombuffer(data, "<f4")
    if not got:
        # An ordinary MP4 can be read only when it is complete.
        command[command.index("pipe:0")] = str(recording)
        for data in _decoded(command, None, cancellation, ended_after):
            yield numpy.frombuffer(data, "<f4")


def _decoded(
    command: list[str],
    growing: Path | None,
    cancellation: CancellationToken,
    ended_after: float,
) -> Iterable[bytes]:
    process = subprocess.Popen(
        command,
        stdin=subprocess.PIPE if growing else subprocess.DEVNULL,
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
    )
    pieces: queue.SimpleQueue[bytes | None] = queue.SimpleQueue()

    def read() -> None:
        assert process.stdout
        rest = b""
        while data := process.stdout.read1(1 << 16):
            data = rest + data
            whole = len(data) - len(data) % 4
            rest = data[whole:]
            if whole:
                pieces.put(data[:whole])
        pieces.put(None)
        process.stdout.close()

    threading.Thread(target=read, daemon=True).start()
    if growing:
        threading.Thread(
            target=_pour, args=(growing, process, cancellation, ended_after), daemon=True
        ).start()
    try:
        while True:
            cancellation.raise_if_cancelled()
            try:
                piece = pieces.get(timeout=0.5)
            except queue.Empty:
                continue
            if piece is None:
                return
            yield piece
    finally:
        process.kill()
        process.wait()


def _pour(
    recording: Path,
    process: subprocess.Popen[bytes],
    cancellation: CancellationToken,
    ended_after: float,
) -> None:
    """Gives FFmpeg what OBS adds, until nothing comes any more."""
    assert process.stdin
    try:
        with recording.open("rb") as file, process.stdin as target:
            last = time.monotonic()
            while not cancellation.is_cancelled:
                if data := file.read(1 << 20):
                    target.write(data)
                    target.flush()
                    last = time.monotonic()
                elif time.monotonic() - last >= ended_after:
                    return
                else:
                    time.sleep(min(0.5, ended_after / 4))
    except (OSError, ValueError):
        # FFmpeg ended, or the file is gone.
        return


def _pause(seconds: float, cancellation: CancellationToken) -> None:
    end = time.monotonic() + seconds
    while time.monotonic() < end:
        cancellation.raise_if_cancelled()
        time.sleep(0.1)
