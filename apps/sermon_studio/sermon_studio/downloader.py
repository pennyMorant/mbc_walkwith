"""Fetches the sound and cover of the church's own video from YouTube, without
signing in.

Public and unlisted videos open by their link. A private one does not: that
would need an account on this computer.
"""

from __future__ import annotations

import re
from datetime import datetime
from pathlib import Path
from typing import Any, Callable
from urllib.parse import parse_qs, urlsplit

from .processing_control import CancellationToken, ProcessingCancelled
from .youtube_helper import javascript_runtimes

ProgressFn = Callable[[int], None]

# Only the sound is used, and a whole service of it is fetched in minutes.
_FORMAT = "ba[ext=m4a]/ba/b"
_VIDEO_ID = re.compile(r"[A-Za-z0-9_-]{11}")
_WATCH_HOST = "www.youtube.com"
_HOSTS = {"youtube.com", _WATCH_HOST, "m.youtube.com", "studio.youtube.com"}


def video_id(link: str) -> str:
    """The video a pasted link names: a watch, share, live, Shorts or Studio link."""
    address = urlsplit(link.strip() if "://" in link else f"https://{link.strip()}")
    parts = [part for part in address.path.split("/") if part]
    found = ""
    if address.hostname == "youtu.be" and parts:
        found = parts[0]
    elif address.hostname in _HOSTS:
        if parts[:1] == ["watch"]:
            found = parse_qs(address.query).get("v", [""])[0]
        elif len(parts) >= 2 and parts[0] in {"live", "shorts", "embed", "video"}:
            found = parts[1]
    if not _VIDEO_ID.fullmatch(found):
        raise ValueError("This is no link to one YouTube video.")
    return found


def download_sound(
    link: str,
    folder: str | Path,
    ffmpeg_bin: str,
    log: Callable[[str], None],
    progress: ProgressFn,
    cancellation: CancellationToken,
) -> Path:
    """The downloaded file, named by date and title. One already there is kept."""
    address = f"https://{_WATCH_HOST}/watch?v={video_id(link)}"
    try:
        import yt_dlp
    except ModuleNotFoundError as error:
        raise RuntimeError(
            "yt-dlp is not installed. Install with 'pip install -e .[local]'."
        ) from error

    folder = Path(folder).expanduser().resolve()
    folder.mkdir(parents=True, exist_ok=True)
    shown = _Progress(progress, cancellation)
    options: dict[str, Any] = {
        "format": _FORMAT,
        # An ended stream comes in hundreds of small pieces.
        "concurrent_fragment_downloads": 8,
        # The church's picture for this sermon; beside the sound, same name.
        "writethumbnail": True,
        "postprocessors": [
            {"key": "FFmpegThumbnailsConvertor", "format": "jpg", "when": "before_dl"}
        ],
        "ffmpeg_location": ffmpeg_bin if "/" in ffmpeg_bin else None,
        "match_filter": _refuse_running_stream,
        "noplaylist": True,
        # Standard output belongs to the answers of desktop_bridge.py.
        "logger": _Log(log),
        "noprogress": True,
        "progress_hooks": [shown],
        "js_runtimes": javascript_runtimes(log, cancellation),
    }
    try:
        with yt_dlp.YoutubeDL(options) as downloader:
            info = downloader.extract_info(address, download=False)
            name = f"{_day(info or {})} %(title).80B [%(id)s].%(ext)s"
            downloader.params["outtmpl"]["default"] = str(folder / name)
            info = downloader.process_ie_result(info, download=True)
    except yt_dlp.utils.DownloadError as error:
        cancellation.raise_if_cancelled()
        raise RuntimeError(_reason(str(error))) from error
    cancellation.raise_if_cancelled()
    files = (info or {}).get("requested_downloads") or []
    if not files:
        raise RuntimeError("The stream is still running. Try again after it has ended.")
    progress(100)
    return Path(files[0]["filepath"])


def _day(info: dict[str, Any]) -> str:
    """The day it was held, on this computer's clock. YouTube's own date is that
    of Greenwich, where a Sunday in California can end as Monday."""
    moment = info.get("release_timestamp") or info.get("timestamp")
    if moment:
        return datetime.fromtimestamp(moment).strftime("%Y-%m-%d")
    day = str(info.get("upload_date") or "")
    return f"{day[:4]}-{day[4:6]}-{day[6:]}" if len(day) == 8 else "undated"


def _refuse_running_stream(info: dict[str, Any], *, incomplete: bool) -> str | None:
    # Just ended ("post_live"), it can be fetched while YouTube still prepares it.
    if info.get("live_status") in {"is_live", "is_upcoming"}:
        return "The stream has not ended."
    return None


def _reason(message: str) -> str:
    text = re.sub(r"\x1b\[[0-9;]*m", "", message)
    text = re.sub(r"^ERROR:\s*(\[[^\]]+\]\s*[\w-]{11}:\s*)?", "", text)
    if "Private video" in text:
        return (
            "This video is private. Set it to Unlisted in YouTube Studio, "
            "download it here, then set it back."
        )
    if "HTTP Error 403" in text or "Sign in to confirm" in text:
        return (
            f"YouTube refused the download ({text.splitlines()[0]}). Try again later, "
            "or update yt-dlp: pip install -U 'yt-dlp[default]'"
        )
    return text


class _Progress:
    def __init__(self, report: ProgressFn, cancellation: CancellationToken) -> None:
        self._report = report
        self._cancellation = cancellation
        self._highest = 0

    def __call__(self, state: dict[str, Any]) -> None:
        if self._cancellation.is_cancelled:
            raise ProcessingCancelled("The download was cancelled.")
        if state.get("fragment_count"):
            done, total = state.get("fragment_index") or 0, state["fragment_count"]
        else:
            done = state.get("downloaded_bytes") or 0
            total = state.get("total_bytes") or state.get("total_bytes_estimate")
        if total:
            self._highest = max(self._highest, min(round(100 * done / total), 99))
            self._report(self._highest)


class _Log:
    def __init__(self, log: Callable[[str], None]) -> None:
        self._log = log

    def debug(self, message: str) -> None:
        pass

    def info(self, message: str) -> None:
        pass

    def warning(self, message: str) -> None:
        self._log(f"Note: {message}")

    def error(self, message: str) -> None:
        pass
