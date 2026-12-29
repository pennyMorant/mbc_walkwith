from __future__ import annotations

import json
import shutil
import tempfile
from pathlib import Path
from typing import Callable

from .audio import create_transcription_audio, extract_audio, probe_media
from .church_api import SENT_NOTE
from .config import AppConfig
from .media_range import format_time_position, resolve_media_range
from .models import MediaProbe, MediaRange, OutputFiles, ProcessingResult, TranscriptPayload
from .obs_recording import kept_transcript
from .output_writer import write_outputs
from .project_store import create_output_files, publish_output_files
from .processing_control import CancellationToken
from .transcriber import transcribe_audio

LogFn = Callable[[str], None]
ProgressFn = Callable[[int], None]
StageFn = Callable[[str], None]

# Of 100: transcribing takes nearly all the time.
BEFORE_TRANSCRIBING = 5
AFTER_TRANSCRIBING = 98


def process_media(
    config: AppConfig,
    source_file: str | Path,
    output_dir: str | Path | None = None,
    start_seconds: float = 0,
    end_seconds: float | None = None,
    log: LogFn | None = None,
    progress: ProgressFn | None = None,
    cancellation: CancellationToken | None = None,
    stage: StageFn | None = None,
) -> ProcessingResult:
    cancellation = cancellation or CancellationToken()
    cancellation.raise_if_cancelled()
    source = Path(source_file).expanduser().resolve()
    outputs = create_output_files(config.paths.work_dir, source, output_dir)
    if source == outputs.audio_file:
        raise ValueError("The output audio path must not replace the source media.")
    _stage(stage, "inspecting")
    _progress(progress, 1)
    _emit(log, f"Inspecting media: {source}")
    media = probe_media(source, config.paths.ffprobe_bin)
    media_range = resolve_media_range(
        media.duration_seconds,
        start_seconds=start_seconds,
        end_seconds=end_seconds,
    )
    _emit(
        log,
        f"Audio track found: {media.audio_codec}, "
        f"{media.duration_seconds:.1f} seconds",
    )
    _emit(
        log,
        "Processing range: "
        f"{format_time_position(media_range.start_seconds)} - "
        f"{format_time_position(media_range.end_seconds)}",
    )

    with tempfile.TemporaryDirectory(
        prefix=".sermon-studio-stage-",
        dir=outputs.root.parent,
    ) as staging_name:
        staged = create_output_files(
            config.paths.work_dir,
            source,
            output_dir=staging_name,
        )
        _stage(stage, "extracting")
        _emit(log, "Extracting standard M4A audio...")
        extract_audio(
            source,
            staged.audio_file,
            media,
            config.paths.ffmpeg_bin,
            config.audio,
            media_range,
            progress=lambda value: _progress(progress, 1 + round(value * 2)),
            cancellation=cancellation,
        )
        _progress(progress, 3)
        _emit(log, "Audio extraction complete.")

        transcript = kept_transcript(
            config, source, media_range, media.duration_seconds
        )
        if transcript:
            _emit(log, "It was transcribed during the stream already.")
        else:
            transcript = _transcribe(
                config, staged, media_range, log, progress, cancellation, stage
            )

        _progress(progress, AFTER_TRANSCRIBING)
        _stage(stage, "writing_outputs")
        _emit(log, "Writing transcript files...")
        cancellation.raise_if_cancelled()
        write_outputs(source, media, media_range, staged, transcript, config)
        is_other = _holds_another(outputs, media)
        publish_output_files(staged, outputs)
    if is_other:
        # Else it would replace, at the church, the sermon that was here before.
        for name in (SENT_NOTE, "cover.jpg"):
            (outputs.root / name).unlink(missing_ok=True)
    copy_cover(source, outputs.root)

    _progress(progress, 100)
    _stage(stage, "completed")
    _emit(log, f"Processing complete: {outputs.root}")
    return ProcessingResult(
        source_file=source,
        media=media,
        media_range=media_range,
        outputs=outputs,
        transcript=transcript,
    )


def _transcribe(
    config: AppConfig,
    staged: OutputFiles,
    media_range: MediaRange,
    log: LogFn | None,
    progress: ProgressFn | None,
    cancellation: CancellationToken,
    stage: StageFn | None,
) -> TranscriptPayload:
    _stage(stage, "preparing_audio")
    _emit(log, "Preparing temporary transcription audio...")
    create_transcription_audio(
        staged.audio_file,
        staged.transcription_audio_file,
        config.paths.ffmpeg_bin,
        duration_seconds=media_range.duration_seconds,
        progress=lambda value: _progress(progress, 3 + round(value * 2)),
        cancellation=cancellation,
    )
    _progress(progress, BEFORE_TRANSCRIBING)

    # Nothing is heard until the model is loaded, which takes a while.
    waiting = True

    def heard(value: float) -> None:
        nonlocal waiting
        if waiting:
            waiting = False
            _stage(stage, "transcribing")
            _emit(log, "Transcribing locally with Whisper...")
        share = AFTER_TRANSCRIBING - BEFORE_TRANSCRIBING
        _progress(progress, BEFORE_TRANSCRIBING + round(value * share))

    try:
        _stage(stage, "loading_model")
        _emit(log, f"Loading the speech model {config.transcription.model}...")
        return transcribe_audio(
            staged.transcription_audio_file,
            config.transcription,
            duration_seconds=media_range.duration_seconds,
            progress=heard,
            cancellation=cancellation,
            log=log,
        )
    finally:
        staged.transcription_audio_file.unlink(missing_ok=True)


def _holds_another(outputs: OutputFiles, media: MediaProbe) -> bool:
    """Whether the folder is of another recording with the same file name. The
    length tells: it stays when OBS turns the .mkv into an .mp4."""
    try:
        info = json.loads(outputs.processing_info_file.read_text(encoding="utf-8"))
        return abs(info["source"]["durationSeconds"] - media.duration_seconds) > 1
    except FileNotFoundError:
        return False
    except (OSError, ValueError, KeyError, TypeError):
        return True


def copy_cover(source: Path, folder: Path) -> None:
    """The picture downloaded with the source goes along, as its own file."""
    cover = source.with_suffix(".jpg")
    if cover.is_file():
        shutil.copyfile(cover, folder / "cover.jpg")


def _emit(log: LogFn | None, message: str) -> None:
    if log:
        log(message)


def _progress(progress: ProgressFn | None, value: int) -> None:
    if progress:
        progress(value)


def _stage(stage: StageFn | None, value: str) -> None:
    if stage:
        stage(value)
