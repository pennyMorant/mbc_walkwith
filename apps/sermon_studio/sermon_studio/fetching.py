"""Downloads that go on where they broke off. Nothing is used before its checksum
is right."""

from __future__ import annotations

import hashlib
import ssl
import sys
import time
import urllib.error
import urllib.request
from contextlib import contextmanager
from http.client import HTTPException
from pathlib import Path
from typing import Any, Callable, Iterator

from .processing_control import CancellationToken

_TRIES = 8
_PIECE = 1 << 20


@contextmanager
def alone(mark: Path, cancellation: CancellationToken) -> Iterator[None]:
    """Waits until no other process works at what `mark` stands for: two that
    write into one file spoil it. A process that ends gives it free."""
    mark.parent.mkdir(parents=True, exist_ok=True)
    with mark.open("ab") as file:
        while not _lock(file):
            cancellation.raise_if_cancelled()
            time.sleep(0.2)
        yield


def _lock(file: Any) -> bool:
    try:
        if sys.platform == "win32":
            import msvcrt

            file.seek(0)
            msvcrt.locking(file.fileno(), msvcrt.LK_NBLCK, 1)
        else:
            import fcntl

            fcntl.flock(file, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except (BlockingIOError, PermissionError):
        return False
    return True


def fetch_file(
    address: str,
    target: Path,
    size: int,
    checksum: str | None,
    cancellation: CancellationToken,
    grown: Callable[[int], None] = lambda _size: None,
) -> None:
    """`grown` gets the bytes that are here. One that arrives damaged is
    fetched once more."""

    def show(have: int) -> None:
        cancellation.raise_if_cancelled()
        grown(have)

    for attempt in range(2):
        again(
            lambda: _go_on(address, target, size, show),
            lambda: size_of(target),
            cancellation,
        )
        if not checksum or _sha256(target, cancellation) == checksum:
            return
        target.unlink()
        if attempt:
            raise ValueError(f"{target.name} arrived damaged.")


def again(
    act: Callable[[], None], done: Callable[[], int], cancellation: CancellationToken
) -> None:
    """Tries until nothing moves any more."""
    left = _TRIES
    while True:
        had = done()
        try:
            return act()
        except (OSError, ValueError, HTTPException) as error:
            cancellation.raise_if_cancelled()
            if isinstance(error, urllib.error.HTTPError) and error.code == 404:
                raise
            left = _TRIES if done() > had else left - 1
            if not left:
                raise
            for _ in range(20):
                cancellation.raise_if_cancelled()
                time.sleep(0.1)


def _go_on(address: str, target: Path, size: int, grown: Callable[[int], None]) -> None:
    have = size_of(target)
    if have > size:
        target.unlink()
        have = 0
    if have == size:
        return
    with open_address(address, have) as answer, target.open("ab") as file:
        if have and answer.status != 206:
            file.truncate(0)
            have = 0
        while piece := answer.read(_PIECE):
            file.write(piece)
            have += len(piece)
            grown(have)
    if have != size:
        raise OSError("The connection broke off.")


def open_address(address: str, start: int = 0) -> Any:
    headers = {"User-Agent": "sermon-studio"}
    if start:
        headers["Range"] = f"bytes={start}-"
    request = urllib.request.Request(address, headers=headers)
    return urllib.request.urlopen(request, timeout=30, context=_certificates())


def _certificates() -> ssl.SSLContext:
    import certifi

    return ssl.create_default_context(cafile=certifi.where())


def size_of(file: Path) -> int:
    return file.stat().st_size if file.is_file() else 0


def _sha256(file: Path, cancellation: CancellationToken) -> str:
    result = hashlib.sha256()
    with file.open("rb") as content:
        while piece := content.read(_PIECE * 8):
            cancellation.raise_if_cancelled()
            result.update(piece)
    return result.hexdigest()
