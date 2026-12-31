# Fedora Workstation Setup

This is the recommended setup for the church workstation with a Ryzen 9950X3D
and a Radeon RX 9070 XT. Checked on Fedora 45.
Sermon Studio runs FFmpeg extraction and faster-whisper transcription locally.
It needs no backend credentials, AI summary provider, or VPS worker. Sending a
finished sermon to the church is optional ([README](../README.md#send-to-the-church)).

## System Packages

```sh
sudo dnf install -y \
  python3.14 \
  ffmpeg \
  git \
  cargo gcc-c++ cmake pkgconf \
  alsa-lib-devel fontconfig-devel wayland-devel \
  libxkbcommon-devel libxkbcommon-x11-devel libxcb-devel \
  vulkan-loader
```

## Python Environment

Fedora 45 comes with Python 3.15, for which `onnxruntime` has no package yet:
there `pip install -e .[local]` ends with `ResolutionImpossible`. Take 3.14:

```sh
cd apps/sermon_studio
python3.14 -m venv .venv
source .venv/bin/activate
pip install -U pip
pip install -e .[local]
cargo build --release --manifest-path desktop/Cargo.toml
cp config.fedora44.example.yaml config.yaml
```

With an NVIDIA card, install `.[local,nvidia]` instead.

For CLI-only use, leave out the `cargo build`. Start the window with
`sermon-studio gui --config config.yaml`.

## AMD Graphics Card

Everything goes into the Python environment (5 GB); the system needs no ROCm
and no other group for the user. These packages are for the RX 9070 and 9060
series (`gfx120X`); for another card take its folder of
<https://repo.amd.com/rocm/whl/>.

```sh
curl -LO https://github.com/OpenNMT/CTranslate2/releases/download/v4.9.5/rocm-python-wheels-Linux.zip
unzip -j rocm-python-wheels-Linux.zip '*-cp314-cp314-*' -d rocm_wheel
pip install --force-reinstall --no-deps rocm_wheel/*.whl
pip install --index-url https://repo.amd.com/rocm/whl/gfx120X-all/ \
  rocm-sdk-core==7.13.0 rocm-sdk-libraries-gfx120x-all==7.13.0
sermon-studio doctor --config config.yaml   # "Transcribes on the graphics card"
```

The first three commands are needed again after pip updates `ctranslate2`,
with its new version. Without them the processor transcribes.

## Run

```sh
sermon-studio doctor --config config.yaml

sermon-studio process \
  --config config.yaml \
  --source-file "/path/to/sunday-service.mp4"
```

To remove pre-service or post-service video, select a source range:

```sh
sermon-studio process \
  --config config.yaml \
  --source-file "/path/to/sunday-service.mp4" \
  --start "15:20" \
  --end "48:10"
```

The first run may download the configured Whisper model. Later runs reuse its
local cache. Process one sermon at a time and review the transcript. Then send it
from the window, or upload the M4A audio and corrected text in Admin Web.

Measured here with `large-v3-turbo`, while other programs were running:

| | 7.4 minutes of speech | 52 minutes |
|---|---|---|
| Radeon RX 9070 XT | 15 to 19 s | 95 s |
| Ryzen 9950X3D, 16 threads | 44 to 52 s | not measured |

The window shows Chinese in thin strokes on Fedora: the drawing library takes no
weight from Fedora's variable Noto CJK font. It changes nothing in the files.

See [Sermon Studio](../README.md) and
[Local Sermon Processing](../../../docs/local_sermon_processing.md).
