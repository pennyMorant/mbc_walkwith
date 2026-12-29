"""Deno, which runs the JavaScript of YouTube's pages for yt-dlp. A computer that
never downloads from YouTube does not need it, so it comes with the first one."""

from __future__ import annotations

import platform
import shutil
import sys
import zipfile
from pathlib import Path
from typing import Any, Callable

from .fetching import alone, fetch_file
from .processing_control import CancellationToken

TOOLS = Path("~/.cache/sermon-studio/tools")
_INSTALLED = ("deno", "node", "bun")
_VERSION = "2.9.10"
# The package of Deno's makers on PyPI, for each system the application is built
# for: address, size, checksum.
_PACKAGES = {
    ("darwin", "arm64"): (
        "https://files.pythonhosted.org/packages/e5/d7/"
        "ab82fc094f40477c2cbb641406dc32ecbff5edd6800c9674d62e725de975/"
        f"deno-{_VERSION}-py3-none-macosx_11_0_arm64.whl",
        39_618_823,
        "20287722931cebd2c08783ae781fb798d54a96b8d0d982e732e6aa609ae8a3fb",
    ),
}


def javascript_runtimes(
    log: Callable[[str], None], cancellation: CancellationToken
) -> dict[str, dict[str, Any]]:
    """As yt-dlp takes them. One that is installed here can be too old for it, so
    it counts only where there is no package."""
    package = _PACKAGES.get((sys.platform, platform.machine()))
    if not package:
        return {name: {} for name in _INSTALLED}
    deno = TOOLS.expanduser() / f"deno-{_VERSION}"
    if not deno.is_file():
        log("Downloading Deno, which YouTube's pages need (40 MB, once)...")
        try:
            with alone(deno.with_name(deno.name + ".lock"), cancellation):
                if not deno.is_file():
                    _fetch(package, deno, cancellation)
        except (OSError, ValueError, zipfile.BadZipFile) as error:
            cancellation.raise_if_cancelled()
            raise RuntimeError(
                "Deno could not be downloaded. Check the internet connection and "
                f"try again. ({error})"
            ) from error
    return {"deno": {"path": str(deno)}}


def _fetch(
    package: tuple[str, int, str], deno: Path, cancellation: CancellationToken
) -> None:
    address, size, checksum = package
    archive = deno.with_name(deno.name + ".whl")
    fetch_file(address, archive, size, checksum, cancellation)
    unfinished = deno.with_name(deno.name + ".part")
    with zipfile.ZipFile(archive) as content:
        name = next(name for name in content.namelist() if name.endswith("/deno"))
        with content.open(name) as source, unfinished.open("wb") as target:
            shutil.copyfileobj(source, target)
    unfinished.chmod(0o755)
    # Whole only when it has its name.
    unfinished.replace(deno)
    archive.unlink()
