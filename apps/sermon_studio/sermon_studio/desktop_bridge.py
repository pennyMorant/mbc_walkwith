"""What the desktop program (desktop/) asks of this package.

Every answer is one JSON object on a line of standard output. A process run
writes one for each step and stops when its standard input closes, so it never
outlives the window that started it.
"""

from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import threading
from dataclasses import replace
from pathlib import Path
from typing import Any

from . import obs_recording
from .audio import probe_media
from .church_api import ChurchApi, ChurchApiError, SermonToSend
from .config import AppConfig
from .downloader import download_sound
from .models import TranscriptPayload
from .output_writer import save_reviewed_transcript
from .pipeline import process_media
from .processing_control import CancellationToken, ProcessingCancelled
from .project_store import create_output_files, resolve_output_directory
from .sermon_details import read_details
from .speech_model import ensure_model
from .transcriber import OpenTranscriber, speech_in

_EXE = ".exe" if sys.platform == "win32" else ""
DESKTOP_PROGRAM = f"sermon-studio-desktop{_EXE}"


def emit(event: str, **values: Any) -> None:
    print(json.dumps({"event": event, **values}, ensure_ascii=False), flush=True)


def describe(config: AppConfig) -> int:
    emit(
        "described",
        model=config.transcription.model,
        language=config.transcription.language,
        ffmpeg=config.paths.ffmpeg_bin,
        church=config.church.api_base_url,
        obs_dir=obs_recording.usual_folder(),
    )
    return 0


def probe(config: AppConfig, source_file: str) -> int:
    try:
        media = probe_media(source_file, config.paths.ffprobe_bin)
    except (OSError, RuntimeError) as error:
        emit("failed", detail=str(error))
        return 1
    emit(
        "probed",
        duration_seconds=media.duration_seconds,
        audio_codec=media.audio_codec,
        channels=media.channels,
    )
    return 0


def process(
    config: AppConfig,
    source_file: str,
    output_parent: str | None,
    start_seconds: float,
    end_seconds: float | None,
    model: str,
    language: str | None,
) -> int:
    transcription = replace(config.transcription, model=model, language=language)
    config = replace(config, transcription=transcription)
    token = CancellationToken()
    _cancel_when_input_closes(token)
    try:
        _model_first(model, token)
        result = process_media(
            config,
            source_file,
            output_dir=resolve_output_directory(
                config.paths.work_dir, source_file, output_parent
            ),
            start_seconds=start_seconds,
            end_seconds=end_seconds,
            log=lambda text: emit("log", text=text),
            progress=lambda value: emit("progress", value=value),
            cancellation=token,
            stage=lambda name: emit("stage", name=name),
        )
    except ProcessingCancelled:
        emit("cancelled")
        return 1
    except Exception as error:  # noqa: BLE001 # the window shows any reason
        if token.is_cancelled:
            emit("cancelled")
        else:
            emit("failed", detail=str(error))
        return 1
    emit(
        "done",
        output_dir=str(result.outputs.root),
        transcript=result.transcript.text,
    )
    return 0


def download(config: AppConfig, link: str) -> int:
    token = CancellationToken()
    _cancel_when_input_closes(token)
    emit("stage", name="downloading")
    try:
        path = download_sound(
            link,
            Path(config.paths.work_dir) / "downloads",
            config.paths.ffmpeg_bin,
            log=lambda text: emit("log", text=text),
            progress=lambda value: emit("progress", value=value),
            cancellation=token,
        )
    except Exception as error:  # noqa: BLE001 # the window shows any reason
        if token.is_cancelled:
            emit("cancelled")
        else:
            emit("failed", detail=str(error))
        return 1
    emit("downloaded", path=str(path))
    return 0


def details(config: AppConfig, source_file: str, output_dir: str) -> int:
    """What the cover and the file's name tell about the sermon."""
    speakers: list[str] = []
    if config.church.api_base_url:
        try:
            # Named as the church names them already.
            speakers = ChurchApi(config.church.api_base_url).speakers()
        except (ChurchApiError, ValueError):
            pass
    found = read_details(
        Path(output_dir) / "cover.jpg", Path(source_file).stem, speakers
    )
    emit("details", title=found.title, speaker=found.speaker, date=found.date)
    return 0


def sign_in(config: AppConfig) -> int:
    """The email and password come on standard input, never as arguments, which
    every program on the computer can read."""
    asked = json.loads(sys.stdin.readline())
    try:
        token, name = ChurchApi(config.church.api_base_url).sign_in(
            asked["email"], asked["password"]
        )
    except (ChurchApiError, ValueError) as error:
        emit("failed", detail=str(error))
        return 1
    emit("signed_in", refresh_token=token, name=name)
    return 0


def send(config: AppConfig, output_dir: str) -> int:
    folder = Path(output_dir)
    # The first line; the rest of the input stays open until it is cancelled.
    asked = json.loads(_first_line())
    token = CancellationToken()
    _cancel_when_input_closes(token)
    emit("stage", name="sending")
    told = -1

    def progress(part: float) -> None:
        # Asked for every few kilobytes of the sound.
        nonlocal told
        if (value := round(part * 99)) > told:
            told = value
            emit("progress", value=value)

    try:
        api = ChurchApi(config.church.api_base_url)
        refresh_token, name = api.resume(asked["refreshToken"])
        # The one before is used up: the window keeps this one at once.
        emit("signed_in", refresh_token=refresh_token, name=name)
        info = json.loads((folder / "processing_info.json").read_text(encoding="utf-8"))
        sermon = api.send(
            SermonToSend(
                folder=folder,
                title=asked["title"].strip(),
                speaker=asked["speaker"].strip(),
                date=asked["date"].strip(),
                text=asked["text"].strip(),
                transcript_source=info["transcription"]["source"],
                locale=_locale(info["transcription"]["language"], asked["text"]),
                publish=bool(asked["publish"]),
            ),
            config.paths.ffmpeg_bin,
            progress,
            token,
        )
    except ProcessingCancelled:
        emit("cancelled")
        return 1
    except ChurchApiError as error:
        emit("sign_in_needed" if error.is_sign_in else "failed", detail=str(error))
        return 1
    except Exception as error:  # noqa: BLE001 # the window shows any reason
        emit("cancelled") if token.is_cancelled else emit("failed", detail=str(error))
        return 1
    emit("progress", value=100)
    emit("sent", published=sermon["status"] == "published")
    return 0


def _locale(language: str | None, text: str) -> str:
    """One of those the backend knows. The text tells it: a detected language is
    only that of the first words. A sermon in two languages is a Chinese one."""
    chinese = len(re.findall(r"[\u3400-\u9fff]", text))
    if chinese * 4 >= len(re.findall(r"[^\W\d_\u3400-\u9fff]+", text)):
        return "zh-Hans"
    return "es" if language == "es" else "en"


def _first_line() -> str:
    # Not sys.stdin: what it reads ahead would hide that the input closed.
    line = b""
    while not line.endswith(b"\n"):
        block = os.read(0, 1)
        if not block:
            break
        line += block
    return line.decode("utf-8")


def fetch_model(model: str) -> int:
    """Downloads the speech model unless it is here."""
    token = CancellationToken()
    _cancel_when_input_closes(token)

    def progress(percent: float) -> None:
        if percent == 0:
            emit("stage", name="downloading_model")
        emit("progress", value=percent)

    try:
        ensure_model(model, token, progress)
    except ProcessingCancelled:
        emit("cancelled")
        return 1
    except Exception as error:  # noqa: BLE001 # the window shows any reason
        emit("failed", detail=str(error))
        return 1
    emit("model_ready")
    return 0


def _model_first(model: str, token: CancellationToken) -> None:
    """For a run: one that was chosen only now is downloaded first."""

    def progress(percent: float) -> None:
        if percent == 0:
            emit("stage", name="downloading_model")
        if percent % 10 == 0:
            emit("log", text=f"Downloading the speech model {model}: {percent:.0f}%")

    ensure_model(model, token, progress)


def follow_obs(config: AppConfig, folder: str, model: str, language: str | None) -> int:
    """Waits for OBS to record into the folder, and transcribes along."""
    config = replace(
        config,
        transcription=replace(config.transcription, model=model, language=language),
    )
    token = CancellationToken()
    _cancel_when_input_closes(token)
    try:
        place = Path(folder).expanduser()
        if not place.is_dir():
            raise ValueError(f"There is no folder {place}.")
        _model_first(model, token)
        emit("stage", name="waiting_for_obs")
        recording = obs_recording.wait_for_recording(place, token)
        emit("followed", path=str(recording))
        emit("stage", name="loading_model")
        transcriber = OpenTranscriber(
            config.transcription, token, lambda text: emit("log", text=text)
        )
        emit("stage", name="following_obs")
        obs_recording.follow(
            recording,
            config,
            transcriber.hear,
            speech_in,
            lambda seconds, text: emit("heard", seconds=seconds, text=text),
            token,
        )
    except ProcessingCancelled:
        emit("cancelled")
        return 1
    except Exception as error:  # noqa: BLE001 # the window shows any reason
        emit("cancelled") if token.is_cancelled else emit("failed", detail=str(error))
        return 1
    emit("stream_ended", path=str(recording))
    return 0


def save_transcript(config: AppConfig, source_file: str, output_dir: str) -> int:
    """Replaces the text files with the reviewed text on standard input."""
    outputs = create_output_files(config.paths.work_dir, source_file, output_dir)
    try:
        info = json.loads(outputs.processing_info_file.read_text(encoding="utf-8"))
        transcription = info["transcription"]
        save_reviewed_transcript(
            outputs,
            Path(source_file).stem,
            TranscriptPayload(
                text=sys.stdin.buffer.read().decode("utf-8"),
                source=transcription["source"],
                language=transcription["language"],
            ),
        )
    except (OSError, KeyError, TypeError, ValueError) as error:
        emit("failed", detail=f"The transcript was not saved: {error}")
        return 1
    emit("saved")
    return 0


def run_desktop(config_path: str) -> int:
    program = _desktop_program()
    if program is None:
        raise RuntimeError(
            "The desktop program is not built. In apps/sermon_studio/desktop run: "
            "cargo build --release"
        )
    engine = Path(sys.executable).parent / f"sermon-studio{_EXE}"
    return subprocess.call(
        [str(program), "--config", str(Path(config_path).expanduser().resolve()),
         "--engine", str(engine)]
    )


def _desktop_program() -> Path | None:
    beside = Path(sys.executable).parent / DESKTOP_PROGRAM
    built = Path(__file__).resolve().parents[1] / "desktop/target/release" / DESKTOP_PROGRAM
    return next((path for path in (beside, built) if path.is_file()), None)


def _cancel_when_input_closes(token: CancellationToken) -> None:
    def wait() -> None:
        # Not sys.stdin: Python cannot exit while a thread waits inside it.
        while os.read(0, 1024):
            pass
        token.cancel()

    threading.Thread(target=wait, daemon=True).start()
