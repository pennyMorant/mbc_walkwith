"""Sends a finished sermon to the church's backend, as the Admin Web does.

It signs in as a co-worker: the backend decides what that account may do. The
password is used once and never kept; the window keeps the refresh token in the
system's keychain. Each refresh replaces it, so the new one must be kept before
anything else happens.
"""

from __future__ import annotations

import json
import mimetypes
import ssl
import subprocess
import uuid
from dataclasses import dataclass
from pathlib import Path
from typing import Any, BinaryIO, Callable
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

from .processing_control import CancellationToken

ProgressFn = Callable[[float], None]
SENT_NOTE = "sent_sermon.json"
_PREVIEW_SIDE = 640
_TIMEOUT = 60
_LOCAL = {"localhost", "127.0.0.1", "::1"}


class ChurchApiError(RuntimeError):
    def __init__(self, message: str, code: str = "", status: int = 0) -> None:
        super().__init__(message)
        self.code = code
        self.status = status

    @property
    def is_sign_in(self) -> bool:
        return self.status == 401


@dataclass(frozen=True)
class SermonToSend:
    folder: Path
    title: str
    speaker: str
    date: str
    text: str
    transcript_source: str
    locale: str
    publish: bool


class _NoRedirect(HTTPRedirectHandler):
    """A redirect would carry the token to another address."""

    def redirect_request(self, *_args: Any, **_kwargs: Any) -> None:
        return None


class ChurchApi:
    def __init__(self, base_url: str) -> None:
        address = urlsplit(base_url.strip())
        secure = address.scheme == "https"
        if not address.hostname or not (
            secure or (address.scheme == "http" and address.hostname in _LOCAL)
        ):
            raise ValueError(
                "Set church.api_base_url in the configuration to the address of "
                "the church's backend, such as https://api.example.org/v1."
            )
        self._base = base_url.strip().rstrip("/")
        self._token = ""
        self._open = build_opener(_NoRedirect).open

    def sign_in(self, email: str, password: str) -> tuple[str, str]:
        """The refresh token to keep, and the co-worker's name."""
        return self._start("login", {"email": email, "password": password})

    def resume(self, refresh_token: str) -> tuple[str, str]:
        return self._start("refresh", {"refreshToken": refresh_token})

    def _start(self, action: str, body: dict[str, str]) -> tuple[str, str]:
        session = self._json("POST", f"/admin/auth/{action}", body)
        self._token = session["accessToken"]
        return session["refreshToken"], str((session.get("user") or {}).get("name", ""))

    def speakers(self) -> list[str]:
        return list(self._json("GET", "/sermons/facets").get("speakers") or [])

    def send(
        self,
        sermon: SermonToSend,
        ffmpeg: str,
        progress: ProgressFn,
        cancellation: CancellationToken,
    ) -> dict[str, Any]:
        """Creates the sermon, or updates the one this folder made before: a
        lost connection, or pressing again, never makes a second."""
        note = _Note(sermon.folder / SENT_NOTE, self._base)
        cover = self._send_cover(sermon, ffmpeg, note)
        cancellation.raise_if_cancelled()
        content = {
            "sourceLocale": sermon.locale,
            "title": sermon.title,
            "speaker": sermon.speaker,
            "sermonDate": sermon.date,
            "transcript": {
                "text": sermon.text,
                "source": sermon.transcript_source,
                "updatedAt": None,
            },
            **({"coverMediaId": cover} if cover else {}),
        }
        saved = self._save(content, note)
        note.keep("sermonId", saved["id"])
        audio = sermon.folder / "sermon_audio.m4a"
        size = audio.stat().st_size
        if (saved.get("audio") or {}).get("sizeBytes") != size:
            with audio.open("rb") as file:
                saved = self._request(
                    "POST",
                    f"/admin/sermons/{quote(saved['id'])}/audio",
                    _Reader(file, size, progress, cancellation),
                    {
                        "content-type": "audio/mp4",
                        "content-length": str(size),
                        "x-file-name": quote(audio.name),
                        "x-sermon-revision": str(saved["revision"]),
                    },
                    # The backend stores all of it before it answers.
                    timeout=600,
                )
        progress(1.0)
        cancellation.raise_if_cancelled()
        if sermon.publish and saved["status"] != "published":
            saved = self._json(
                "POST",
                f"/admin/sermons/{quote(saved['id'])}/publish",
                {},
                {"x-sermon-revision": str(saved["revision"])},
            )
        return saved

    def _save(self, content: dict[str, Any], note: _Note) -> dict[str, Any]:
        earlier = note.get("sermonId")
        if earlier:
            path = f"/admin/sermons/{quote(earlier)}"
            try:
                current = self._json("GET", path)
                return self._json(
                    "PATCH",
                    path,
                    content,
                    {"x-sermon-revision": str(current["revision"])},
                )
            except ChurchApiError as error:
                if error.status != 404:
                    raise
                # Deleted in the Admin Web since: send it anew.
                note.forget("sermonId", "draftRequestId")
        return self._create(content, note)

    def _create(self, content: dict[str, Any], note: _Note) -> dict[str, Any]:
        path = "/admin/sermons/local-drafts"
        request = {"clientRequestId": note.request_id("draftRequestId"), **content}
        try:
            return self._json("POST", path, request)
        except ChurchApiError as error:
            if error.code != "idempotency_conflict":
                raise
        # The answer to an earlier send was lost and the text was changed since.
        raise ChurchApiError(
            "An earlier send may have arrived. Look in the Admin Web, delete that "
            f"draft, then remove {SENT_NOTE} from the output folder and send again."
        )

    def _send_cover(self, sermon: SermonToSend, ffmpeg: str, note: _Note) -> str:
        cover = sermon.folder / "cover.jpg"
        if not cover.is_file():
            return ""
        mark = f"{cover.stat().st_size}-{cover.stat().st_mtime_ns}"
        if note.get("coverMark") == mark and note.get("coverMediaId"):
            return note.get("coverMediaId")
        if note.get("coverMark") != mark:
            note.forget("coverRequestId", "coverMediaId")
            note.keep("coverMark", mark)
        preview = _small_copy(cover, ffmpeg)
        query = urlencode(
            {
                "clientRequestId": note.request_id("coverRequestId"),
                "previewBytes": len(preview),
                "altText": sermon.title[:500],
            }
        )
        asset = self._request(
            "POST",
            f"/admin/media/images?{query}",
            cover.read_bytes() + preview,
            {
                "content-type": mimetypes.guess_type(cover.name)[0] or "image/jpeg",
                "x-file-name": quote(cover.name),
            },
        )
        note.keep("coverMediaId", asset["id"])
        return asset["id"]

    def _json(
        self,
        method: str,
        path: str,
        body: dict[str, Any] | None = None,
        headers: dict[str, str] | None = None,
    ) -> dict[str, Any]:
        data = None if body is None else json.dumps(body).encode()
        kind = {} if body is None else {"content-type": "application/json"}
        return self._request(method, path, data, {**kind, **(headers or {})})

    def _request(
        self,
        method: str,
        path: str,
        body: Any,
        headers: dict[str, str],
        timeout: int = _TIMEOUT,
    ) -> dict[str, Any]:
        if self._token:
            headers = {**headers, "authorization": f"Bearer {self._token}"}
        headers = {"accept": "application/json", "user-agent": "SermonStudio", **headers}
        request = Request(self._base + path, data=body, method=method, headers=headers)
        try:
            with self._open(request, timeout=timeout) as answer:
                return json.load(answer)["data"]
        except HTTPError as error:
            raise _told(error) from error
        except (URLError, TimeoutError, ConnectionError, ssl.SSLError) as error:
            reason = getattr(error, "reason", error)
            raise ChurchApiError(
                f"The church's backend could not be reached: {reason}"
            ) from error


class _Note:
    """What of this folder is at the backend already."""

    def __init__(self, path: Path, address: str) -> None:
        self._path = path
        self._address = address
        try:
            kept = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            kept = {}
        # Another backend knows nothing of it.
        same = isinstance(kept, dict) and kept.get("backend") == address
        self._kept: dict[str, str] = kept if same else {}

    def get(self, key: str) -> str:
        return self._kept.get(key, "")

    def keep(self, key: str, value: str) -> None:
        self._kept[key] = value
        self._write()

    def forget(self, *keys: str) -> None:
        for key in keys:
            self._kept.pop(key, None)
        self._write()

    def request_id(self, key: str) -> str:
        """Kept before it is used, so that a lost answer can be asked again."""
        if not self.get(key):
            self.keep(key, str(uuid.uuid4()))
        return self.get(key)

    def _write(self) -> None:
        temporary = self._path.with_suffix(".tmp")
        content = json.dumps({"backend": self._address, **self._kept}, indent=2)
        temporary.write_text(content + "\n", encoding="utf-8")
        temporary.replace(self._path)


class _Reader:
    """Tells how much of a file is sent, and stops when asked to."""

    def __init__(
        self,
        file: BinaryIO,
        size: int,
        progress: ProgressFn,
        cancellation: CancellationToken,
    ) -> None:
        self._file, self._size = file, size
        self._progress, self._cancellation = progress, cancellation
        self._sent = 0

    def read(self, count: int = -1) -> bytes:
        self._cancellation.raise_if_cancelled()
        block = self._file.read(count)
        self._sent += len(block)
        self._progress(min(1.0, self._sent / max(1, self._size)))
        return block


def _small_copy(cover: Path, ffmpeg: str) -> bytes:
    """For lists; without it the App shows the large one."""
    fit = f"scale='min({_PREVIEW_SIDE},iw)':'min({_PREVIEW_SIDE},ih)'"
    try:
        made = subprocess.run(
            [ffmpeg, "-v", "error", "-i", str(cover),
             "-vf", f"{fit}:force_original_aspect_ratio=decrease",
             "-frames:v", "1", "-q:v", "4", "-f", "mjpeg", "pipe:1"],
            capture_output=True,
            stdin=subprocess.DEVNULL,
            check=True,
        )
    except (OSError, subprocess.CalledProcessError):
        return b""
    return made.stdout


def _told(error: HTTPError) -> ChurchApiError:
    try:
        told = json.load(error).get("error") or {}
    except (ValueError, AttributeError):
        told = {}
    message = told.get("message") or f"The church's backend answered {error.code}."
    details = told.get("details")
    fields = details.get("fieldErrors") if isinstance(details, dict) else None
    if isinstance(fields, dict) and fields:
        message += " " + "; ".join(
            f"{name}: {', '.join(map(str, reasons))}" for name, reasons in fields.items()
        )
    return ChurchApiError(message, told.get("code", ""), error.code)
