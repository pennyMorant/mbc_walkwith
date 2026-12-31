"""Sermon Studio local processing tool."""

import os

__all__ = ["__version__"]

__version__ = "0.1.0"

# onnxruntime, which finds where someone speaks, otherwise reports its use to
# Microsoft: the processor, the memory and the system of this computer.
os.environ.setdefault("ORT_DISABLE_TELEMETRY", "1")
