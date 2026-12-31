"""The speech model: on this computer already, or downloaded once.

huggingface_hub starts a broken download from the beginning, and a church's line
can break more than once in 1.6 GB: `fetching.py` goes on where it stopped.
"""

from __future__ import annotations

import json
import shutil
from fnmatch import fnmatch
from http.client import HTTPException
from pathlib import Path
from typing import Any, Callable

from .fetching import again, alone, fetch_file, open_address, size_of
from .hardware import prepare_card_libraries
from .processing_control import CancellationToken

MODELS = Path("~/.cache/sermon-studio/models")
_HUB = "https://huggingface.co"
_FILES = ("config.json", "preprocessor_config.json", "model.bin", "tokenizer.json", "vocabulary.*")


def local_model(name: str) -> str | None:
    """Its folder. Asks nobody, so that it also works without the internet."""
    prepare_card_libraries()
    from faster_whisper import download_model

    for folder in (Path(name).expanduser(), _folder(name)):
        if (folder / "model.bin").is_file():
            return str(folder)
    try:
        # Other programs that use Whisper keep it here.
        folder = Path(download_model(name, local_files_only=True))
    except OSError:
        return None
    # A download that broke off leaves some of them.
    whole = all(any(folder.glob(file)) for file in ("config.json", "model.bin", "vocabulary.*"))
    return str(folder) if whole else None


def ensure_model(
    name: str,
    cancellation: CancellationToken,
    progress: Callable[[int], None] | None = None,
) -> str:
    """`progress` gets each percent from 0, and nothing when it is here."""
    if folder := local_model(name):
        return folder
    from faster_whisper.utils import _MODELS

    tell = progress or (lambda _percent: None)
    tell(0)
    folder = _folder(name)
    # Whole only when it has its name.
    unfinished = folder.with_name(folder.name + ".part")
    try:
        with alone(folder.with_name(folder.name + ".lock"), cancellation):
            # Another window can have fetched it meanwhile.
            if found := local_model(name):
                return found
            unfinished.mkdir(exist_ok=True)
            _fetch(_MODELS.get(name, name), unfinished, cancellation, tell)
            unfinished.replace(folder)
    except (OSError, ValueError, HTTPException) as error:
        cancellation.raise_if_cancelled()
        raise RuntimeError(
            "The speech model could not be downloaded. Check the internet "
            f"connection and try again; it goes on where it stopped. ({error})"
        ) from error
    return str(folder)


def _folder(name: str) -> Path:
    return MODELS.expanduser() / name.replace("/", "--")


def _fetch(
    repository: str,
    folder: Path,
    cancellation: CancellationToken,
    tell: Callable[[int], None],
) -> None:
    about: dict[str, Any] = {}

    def ask() -> None:
        with open_address(f"{_HUB}/api/models/{repository}?blobs=true") as answer:
            about.update(json.load(answer))

    again(ask, lambda: 0, cancellation)
    files = [
        file for file in about["siblings"]
        if any(fnmatch(file["rfilename"], wanted) for wanted in _FILES)
    ]
    if not any(file["rfilename"] == "model.bin" for file in files):
        raise ValueError(f"{repository} is no model for faster-whisper.")
    total = sum(file["size"] for file in files)
    missing = total - sum(size_of(folder / file["rfilename"]) for file in files)
    if shutil.disk_usage(folder).free < missing + 500_000_000:
        raise OSError(f"The disk needs {missing / 1e9 + 0.5:.1f} GB of free space.")
    before = 0
    last = 0

    def grown(size: int) -> None:
        nonlocal last
        cancellation.raise_if_cancelled()
        percent = min(99, (before + size) * 100 // total)
        if percent > last:
            last = percent
            tell(percent)

    for file in files:
        target = folder / file["rfilename"]
        address = f"{_HUB}/{repository}/resolve/{about['sha']}/{file['rfilename']}"
        checksum = (file.get("lfs") or {}).get("sha256")

        fetch_file(address, target, file["size"], checksum, cancellation, grown)
        before += file["size"]
