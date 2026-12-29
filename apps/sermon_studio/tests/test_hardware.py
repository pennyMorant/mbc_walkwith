from __future__ import annotations

import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

from sermon_studio.config import TranscriptionConfig
from sermon_studio.hardware import Hardware, _linux_cores, choices, physical_cores

AUTO = TranscriptionConfig("faster-whisper", "large-v3-turbo", "auto", "int8")


def engine(mps: int = 0, cuda: int = 0, types: tuple[str, ...] = ()) -> SimpleNamespace:
    return SimpleNamespace(
        get_mps_device_count=lambda: mps,
        get_cuda_device_count=lambda: cuda,
        get_supported_compute_types=lambda _device: set(types),
    )


class HardwareTest(unittest.TestCase):
    def devices(self, found: SimpleNamespace) -> list[tuple[str, str]]:
        return [(item.device, item.compute_type) for item in choices(AUTO, found)]

    def test_the_fastest_comes_first_and_the_processor_is_always_left(self) -> None:
        self.assertEqual(self.devices(engine()), [("cpu", "int8")])
        self.assertEqual(
            self.devices(engine(mps=1)), [("mps", "float16"), ("cpu", "int8")]
        )
        self.assertEqual(
            self.devices(engine(cuda=1, types=("float16", "int8_float16", "int8"))),
            [("cuda", "float16"), ("cuda", "int8_float16"), ("cpu", "int8")],
        )
        # An old card without half precision.
        self.assertEqual(
            self.devices(engine(cuda=1, types=("int8", "float32"))),
            [("cuda", "int8"), ("cpu", "int8")],
        )

    def test_a_broken_driver_or_an_older_engine_is_no_card(self) -> None:
        def broken() -> int:
            raise RuntimeError("driver too old")

        self.assertEqual(
            self.devices(SimpleNamespace(get_cuda_device_count=broken)),
            [("cpu", "int8")],
        )

    def test_what_is_chosen_by_name_stays(self) -> None:
        card = TranscriptionConfig("faster-whisper", "medium", "cuda", "int8_float16")
        self.assertEqual(choices(card), [Hardware("cuda", "int8_float16")])
        for config in (
            TranscriptionConfig("faster-whisper-cpu", "medium", "auto", "int8"),
            TranscriptionConfig("faster-whisper", "medium", "cpu", "int8"),
        ):
            self.assertEqual([item.device for item in choices(config)], ["cpu"])

    def test_counts_cores_and_not_threads(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            for thread in range(8):
                topology = Path(directory) / f"cpu{thread}" / "topology"
                topology.mkdir(parents=True)
                (topology / "physical_package_id").write_text("0\n")
                (topology / "core_id").write_text(f"{thread % 4}\n")
            self.assertEqual(_linux_cores(Path(directory)), 4)
        with (
            patch("platform.system", return_value="Windows"),
            patch("platform.machine", return_value="AMD64"),
            patch("os.cpu_count", return_value=32),
        ):
            self.assertEqual(physical_cores(), 16)


if __name__ == "__main__":
    unittest.main()
