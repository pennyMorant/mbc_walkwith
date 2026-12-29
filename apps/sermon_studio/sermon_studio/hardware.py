"""Which part of this computer transcribes.

`auto` takes the fastest there is: the graphics chip of an Apple Silicon Mac,
an NVIDIA card on Windows or Linux, else the processor with all its real
cores. A card can be there and still not work (a missing library, too little
memory), so there is always a next one to try.
"""

from __future__ import annotations

import ctypes
import importlib.util
import os
import platform
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from .config import TranscriptionConfig


@dataclass(frozen=True)
class Hardware:
    device: str
    compute_type: str
    # Of the processor; 0 lets the engine decide.
    threads: int = 0

    @property
    def label(self) -> str:
        if self.device == "mps":
            return "the graphics chip of this Mac"
        if self.device == "cuda":
            return f"the graphics card ({self.compute_type})"
        return f"the processor ({self.threads or 'default'} threads)"


def choices(config: TranscriptionConfig, engine: Any = None) -> list[Hardware]:
    """What to try, the fastest first. `engine` is the ctranslate2 module."""
    processor = Hardware("cpu", "int8", physical_cores())
    if config.provider.strip().lower() == "faster-whisper-cpu" or config.device == "cpu":
        return [Hardware("cpu", config.compute_type, physical_cores())]
    if config.device != "auto":
        # Chosen by name: used as it is, and its failure is told.
        return [Hardware(config.device, config.compute_type)]
    if engine is None:
        prepare_nvidia_libraries()
        import ctranslate2 as engine
    found = []
    if _count(engine, "get_mps_device_count"):
        found.append(Hardware("mps", "float16"))
    if _count(engine, "get_cuda_device_count"):
        supported = engine.get_supported_compute_types("cuda")
        # The second needs about half the memory of the first.
        found += [
            Hardware("cuda", kind)
            for kind in ("float16", "int8_float16", "int8")
            if kind in supported
        ][:2]
    return [*found, processor]


def physical_cores() -> int:
    """Real cores: two threads on one core make transcribing slower. On a Mac
    only the fast ones."""
    system = platform.system()
    cores = None
    if system == "Darwin":
        cores = _sysctl("hw.perflevel0.physicalcpu") or _sysctl("hw.physicalcpu")
    elif system == "Linux":
        cores = _linux_cores(Path("/sys/devices/system/cpu"))
    logical = os.cpu_count() or 1
    if cores is None:
        # Windows tells only the threads; there most processors run two a core.
        two_each = platform.machine().lower() in {"amd64", "x86_64"}
        cores = logical // 2 if two_each else logical
    return max(1, min(cores, logical))


def prepare_nvidia_libraries() -> None:
    """Finds cuBLAS when it came with pip (`pip install -e .[nvidia]`); one
    installed with the CUDA toolkit is found without this."""
    if sys.platform == "darwin":
        return
    spec = None
    if importlib.util.find_spec("nvidia") is not None:
        spec = importlib.util.find_spec("nvidia.cublas")
    if spec is None or not spec.submodule_search_locations:
        return
    package = Path(next(iter(spec.submodule_search_locations)))
    if sys.platform == "win32":
        folder = package / "bin"
        if folder.is_dir():
            os.add_dll_directory(str(folder))
            os.environ["PATH"] = f"{folder}{os.pathsep}{os.environ.get('PATH', '')}"
        return
    # The order matters: the second needs the first.
    for name in ("libcublasLt.so.12", "libcublas.so.12"):
        library = package / "lib" / name
        if library.is_file():
            ctypes.CDLL(str(library), mode=ctypes.RTLD_GLOBAL)


def _count(engine: Any, question: str) -> int:
    ask = getattr(engine, question, None)
    try:
        return int(ask()) if ask else 0
    except RuntimeError:
        # A driver that is too old, or broken.
        return 0


def _sysctl(name: str) -> int | None:
    try:
        answer = subprocess.run(
            ["sysctl", "-n", name], capture_output=True, text=True, check=True
        )
        return int(answer.stdout)
    except (OSError, ValueError, subprocess.CalledProcessError):
        return None


def _linux_cores(folder: Path) -> int | None:
    cores = set()
    for topology in folder.glob("cpu[0-9]*/topology"):
        try:
            cores.add(
                (
                    (topology / "physical_package_id").read_text().strip(),
                    (topology / "core_id").read_text().strip(),
                )
            )
        except OSError:
            return None
    return len(cores) or None
