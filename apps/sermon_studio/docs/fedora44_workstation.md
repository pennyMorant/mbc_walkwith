# Fedora 44 Workstation Setup

This is the recommended setup for the church workstation with a Ryzen 9950X3D.
Sermon Studio runs FFmpeg extraction and faster-whisper transcription locally.
It needs no backend credentials, AI summary provider, or VPS worker.

## System Packages

```sh
sudo dnf install -y \
  python3.12 \
  python3.12-pip \
  python3.12-virtualenv \
  ffmpeg \
  git \
  cargo gcc-c++ cmake pkgconf \
  alsa-lib-devel fontconfig-devel wayland-devel \
  libxkbcommon-devel libxkbcommon-x11-devel libxcb-devel \
  vulkan-loader
```

## Python Environment

```sh
cd apps/sermon_studio
python3 -m venv .venv
source .venv/bin/activate
pip install -U pip
pip install -e .[local]
cargo build --release --manifest-path desktop/Cargo.toml
cp config.fedora44.example.yaml config.yaml
```

With an NVIDIA card, install `.[local,nvidia]` and set `device: "auto"` and
`provider: "faster-whisper"` in `config.yaml`.

For CLI-only use, leave out the `cargo build`. Start the window with
`sermon-studio gui --config config.yaml`.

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
local cache. Process one sermon at a time, review the transcript, and manually
upload the M4A audio and corrected text in Admin Web. Sermon Studio has no
upload command.

CPU transcription is the default because it is predictable and fast on the
9950X3D. Future GPU acceleration must preserve the local-only boundary.

See [Sermon Studio](../README.md) and
[Local Sermon Processing](../../../docs/local_sermon_processing.md).
