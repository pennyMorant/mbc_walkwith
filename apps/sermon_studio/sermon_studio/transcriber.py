from __future__ import annotations

import wave
from dataclasses import replace
from pathlib import Path
from typing import Any, Callable

from .config import TranscriptionConfig
from .hardware import Hardware, choices, prepare_nvidia_libraries
from .models import TranscriptPayload, TranscriptSegment
from .processing_control import CancellationToken
from .speech_model import ensure_model

TranscriptionProgressFn = Callable[[float], None]


def transcribe_audio(
    normalized_audio_path: str | Path,
    config: TranscriptionConfig,
    duration_seconds: float | None = None,
    progress: TranscriptionProgressFn | None = None,
    cancellation: CancellationToken | None = None,
    log: Callable[[str], None] | None = None,
) -> TranscriptPayload:
    provider = config.provider.strip().lower()
    if provider not in {"faster-whisper", "faster-whisper-cpu", "faster-whisper-gpu"}:
        raise ValueError(f"Unsupported transcription provider: {config.provider}")
    return _transcribe_with_faster_whisper(
        normalized_audio_path,
        config,
        duration_seconds,
        progress,
        cancellation or CancellationToken(),
        log,
    )


def _transcribe_with_faster_whisper(
    normalized_audio_path: str | Path,
    config: TranscriptionConfig,
    duration_seconds: float | None,
    progress: TranscriptionProgressFn | None,
    cancellation: CancellationToken,
    log: Callable[[str], None] | None,
) -> TranscriptPayload:
    name = config.model
    prepare_nvidia_libraries()
    try:
        from faster_whisper import WhisperModel
    except ModuleNotFoundError as error:
        raise RuntimeError(
            "faster-whisper is not installed. Install with 'pip install -e .[local]'."
        ) from error

    config = replace(config, model=ensure_model(config.model, cancellation))
    samples = _read_samples(Path(normalized_audio_path).expanduser().resolve())
    tries = choices(config)
    for index, hardware in enumerate(tries):
        try:
            if log:
                log(f"Using {hardware.label}.")
            segments, info = _hear(
                WhisperModel, hardware, samples, config,
                duration_seconds, progress, cancellation,
            )
            break
        except (RuntimeError, ValueError, OSError) as error:
            # A cancelled run is no failure of the hardware.
            cancellation.raise_if_cancelled()
            if index + 1 == len(tries):
                raise
            if log:
                log(f"That did not work: {error}")
    if progress:
        progress(1.0)
    text = "\n".join(segment.text for segment in segments).strip()
    if not text:
        raise RuntimeError("Transcription completed but returned empty text.")
    detected_language = getattr(info, "language", None) or config.language
    return TranscriptPayload(
        text=text,
        source=f"faster_whisper:{name}",
        language=detected_language,
        segments=segments,
    )


def _hear(
    whisper_model: Any,
    hardware: Hardware,
    samples: Any,
    config: TranscriptionConfig,
    duration_seconds: float | None,
    progress: TranscriptionProgressFn | None,
    cancellation: CancellationToken,
) -> tuple[list[TranscriptSegment], Any]:
    """The work itself happens as the segments are read, so a card that is out
    of memory fails here and not when the model is loaded."""
    model = _open(whisper_model, hardware, config)
    return _segments(
        model, samples, config, duration_seconds, progress, cancellation
    )


def _open(whisper_model: Any, hardware: Hardware, config: TranscriptionConfig) -> Any:
    return whisper_model(
        config.model,
        device=hardware.device,
        compute_type=hardware.compute_type,
        cpu_threads=hardware.threads,
    )


def _segments(
    model: Any,
    samples: Any,
    config: TranscriptionConfig,
    duration_seconds: float | None,
    progress: TranscriptionProgressFn | None,
    cancellation: CancellationToken,
) -> tuple[list[TranscriptSegment], Any]:
    raw_segments, info = model.transcribe(
        samples,
        language=config.language or None,
        # Without a chosen language each part is heard in its own: a sermon
        # given in Chinese and English by turns.
        multilingual=not config.language,
        # Songs and pauses otherwise become invented sentences.
        vad_filter=True,
        condition_on_previous_text=False,
    )
    segments: list[TranscriptSegment] = []
    for segment in raw_segments:
        cancellation.raise_if_cancelled()
        text = segment.text.strip()
        if not text:
            continue
        item = TranscriptSegment(
            start_seconds=max(0.0, float(segment.start)),
            end_seconds=max(0.0, float(segment.end)),
            text=text,
        )
        segments.append(item)
        if progress and duration_seconds and duration_seconds > 0:
            progress(min(1.0, item.end_seconds / duration_seconds))
    return segments, info


class OpenTranscriber:
    """Keeps the model open, for a recording that comes in pieces."""

    def __init__(
        self,
        config: TranscriptionConfig,
        cancellation: CancellationToken,
        log: Callable[[str], None],
    ) -> None:
        prepare_nvidia_libraries()
        import numpy
        from faster_whisper import WhisperModel

        config = replace(config, model=ensure_model(config.model, cancellation))
        self._config = config
        self._cancellation = cancellation
        tries = choices(config)
        for index, hardware in enumerate(tries):
            try:
                log(f"Using {hardware.label}.")
                self._model = _open(WhisperModel, hardware, config)
                # Some hardware fails only when it works.
                list(self._model.transcribe(numpy.zeros(16_000, numpy.float32))[0])
                return
            except (RuntimeError, ValueError, OSError) as error:
                cancellation.raise_if_cancelled()
                if index + 1 == len(tries):
                    raise
                log(f"That did not work: {error}")

    def hear(self, samples: Any) -> list[TranscriptSegment]:
        found, _ = _segments(
            self._model, samples, self._config, None, None, self._cancellation
        )
        return found


def speech_in(samples: Any, pause: float) -> list[tuple[float, float]]:
    """Where someone speaks, in seconds; shorter pauses do not count."""
    from faster_whisper.vad import VadOptions, get_speech_timestamps

    options = VadOptions(min_silence_duration_ms=int(pause * 1000), speech_pad_ms=0)
    return [
        (part["start"] / 16_000, part["end"] / 16_000)
        for part in get_speech_timestamps(samples, options)
    ]


def _read_samples(path: Path) -> Any:
    """The 16 kHz mono WAV of create_transcription_audio, as Whisper takes it.

    Given the path, faster-whisper would decode it with PyAV, whose newer
    versions it does not work with.
    """
    import numpy

    with wave.open(str(path), "rb") as audio:
        samples = numpy.frombuffer(audio.readframes(audio.getnframes()), numpy.int16)
    return samples.astype(numpy.float32) / 32768.0
