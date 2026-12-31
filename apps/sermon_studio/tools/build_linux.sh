#!/usr/bin/env bash
set -euo pipefail

if [[ "$(uname -s)" != "Linux" || "$(uname -m)" != "x86_64" ]]; then
  echo "This build script requires Linux x86_64." >&2
  exit 1
fi

# Another Python than the system's: PYTHON=python3.14 ./tools/build_linux.sh
python="${PYTHON:-python3}"

command -v ffmpeg >/dev/null || { echo "ffmpeg is required." >&2; exit 1; }
command -v ffprobe >/dev/null || { echo "ffprobe is required." >&2; exit 1; }
command -v cargo >/dev/null || { echo "Rust (cargo) is required." >&2; exit 1; }

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"
"$python" -m venv --clear .build_venv
.build_venv/bin/pip install --upgrade pip
.build_venv/bin/pip install '.[local,build]'
.build_venv/bin/pyinstaller --clean --noconfirm packaging/sermon_studio_linux.spec
cargo build --release --locked --manifest-path desktop/Cargo.toml
cp desktop/target/release/sermon-studio-desktop dist/sermon-studio/
echo "Portable bundle: $root/dist/sermon-studio/"
