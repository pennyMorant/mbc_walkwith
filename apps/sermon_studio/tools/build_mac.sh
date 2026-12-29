#!/usr/bin/env bash
# Builds "Sermon Studio.app" and a disk image to install it from. Everything it
# needs is inside: Python, FFmpeg and the YouTube downloader. The application
# downloads the speech model when it is first opened, and Deno with the first
# video from YouTube (sermon_studio/youtube_helper.py).
#
#   CHURCH_API=https://api.example.org/v1 ./tools/build_mac.sh
#
# Needs Xcode's command line tools, Rust and uv. After changing
# packaging/mac/requirements.in, lock again:
#   uv pip compile --generate-hashes --no-header --python-version 3.12 \
#     --python-platform aarch64-apple-darwin \
#     packaging/mac/requirements.in -o packaging/mac/requirements.txt
set -euo pipefail

FFMPEG_VERSION=9.1
FFMPEG_SHA256=1a4d394ae63d190a526cd052eb4415c156b5c5e2df37efab41a7de0b8fde2433
PYTHON_VERSION=3.12.16

[[ "$(uname -sm)" == "Darwin arm64" ]] || { echo "This needs a Mac with Apple Silicon." >&2; exit 1; }
uv="${UV:-uv}"
for program in "$uv" cargo clang make; do
  command -v "$program" >/dev/null || { echo "$program is required." >&2; exit 1; }
done

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"
version="$(sed -n 's/^version = "\(.*\)"/\1/p' pyproject.toml)"
work="${BUILD_DIR:-$root/build/mac}"
out="${OUT_DIR:-$root/dist}"
app="$work/Sermon Studio.app"
resources="$app/Contents/Resources"
export MACOSX_DEPLOYMENT_TARGET=14.0
mkdir -p "$work" "$out"

# FFmpeg from its source with nothing added: only libraries of the system, LGPL.
ffmpeg="$work/ffmpeg-$FFMPEG_VERSION"
if [[ ! -x "$ffmpeg/ffprobe" ]]; then
  archive="$work/ffmpeg-$FFMPEG_VERSION.tar.xz"
  [[ -f "$archive" ]] || curl -fL --retry 3 -o "$archive" \
    "https://ffmpeg.org/releases/ffmpeg-$FFMPEG_VERSION.tar.xz"
  echo "$FFMPEG_SHA256  $archive" | shasum -a 256 -c -
  tar -xf "$archive" -C "$work"
  (
    cd "$ffmpeg"
    ./configure --disable-autodetect --enable-videotoolbox --enable-audiotoolbox \
      --enable-zlib --disable-doc --disable-ffplay --disable-debug --disable-network
    make -j"$(sysctl -n hw.ncpu)"
  ) >"$work/ffmpeg.log" 2>&1 || { tail -20 "$work/ffmpeg.log" >&2; exit 1; }
fi

cargo build --release --locked --manifest-path desktop/Cargo.toml

rm -rf "$app"
mkdir -p "$app/Contents/MacOS" "$resources/bin" "$resources/licenses"
cp desktop/target/release/sermon-studio-desktop "$app/Contents/MacOS/Sermon Studio"
strip -x "$app/Contents/MacOS/Sermon Studio"
cp "$ffmpeg/ffmpeg" "$ffmpeg/ffprobe" packaging/mac/sermon-studio "$resources/bin/"
cp "$ffmpeg/COPYING.LGPLv2.1" "$resources/licenses/FFmpeg-LGPLv2.1.txt"
sed "s|@CHURCH_API@|${CHURCH_API:-}|" packaging/mac/config.yaml >"$resources/config.yaml"
sed "s|@VERSION@|$version|" packaging/mac/Info.plist >"$app/Contents/Info.plist"

# A Python that runs from any folder.
"$uv" python install --install-dir "$work/python" "$PYTHON_VERSION"
cp -R "$work/python/cpython-$PYTHON_VERSION-macos-aarch64-none" "$resources/python"
python="$resources/python/bin/python3"
"$uv" pip install --python "$python" --break-system-packages --require-hashes \
  --link-mode copy -r packaging/mac/requirements.txt
"$uv" pip install --python "$python" --break-system-packages --no-deps \
  --link-mode copy "$root"
(
  cd "$resources/python"
  rm -rf include share lib/tcl* lib/tk* lib/itcl* lib/libtcl* lib/libtk* lib/pkgconfig \
    lib/python3.12/{test,idlelib,tkinter,turtledemo,ensurepip} \
    lib/python3.12/lib-dynload/_tkinter*
  # Of ONNX's tools, which are not used.
  rm -rf lib/python3.12/site-packages/{sympy,mpmath,isympy.py,pip} \
    lib/python3.12/site-packages/{sympy,mpmath,pip}-*.dist-info
  # Names the folder it was built in.
  find lib/python3.12/site-packages -name direct_url.json -delete
  find bin -mindepth 1 ! -name 'python3*' -delete
)
"$python" -I -m compileall -q --invalidation-mode unchecked-hash \
  -s "$resources" "$resources/python/lib" || true

icons="$work/icon.iconset"
rm -rf "$icons" && mkdir "$icons"
for size in 16 32 128 256 512; do
  sips -z $size $size packaging/mac/icon.png --out "$icons/icon_${size}x$size.png" >/dev/null
  double=$((size * 2))
  sips -z $double $double packaging/mac/icon.png --out "$icons/icon_${size}x$size@2x.png" >/dev/null
done
iconutil -c icns "$icons" -o "$resources/icon.icns"

# Without an Apple developer account: signed by nobody, but whole.
sign="${SIGN_AS:--}"
find "$resources" -type f \( -name '*.so' -o -name '*.dylib' -o -perm -100 \) -print0 |
  while IFS= read -r -d '' file; do
    if file -b "$file" | grep -q Mach-O; then
      codesign --force --sign "$sign" "$file" 2>/dev/null
    fi
  done
codesign --force --sign "$sign" "$app"
codesign --verify --deep --strict "$app"

if grep -rl --binary-files=text -e /opt/homebrew "$resources/bin" "$resources/python/lib"/*.dylib; then
  echo "Something of this computer's Homebrew went in." >&2
  exit 1
fi

image="$out/Sermon-Studio-$version.dmg"
stage="$work/image"
rm -rf "$stage" "$image" && mkdir "$stage"
cp -cR "$app" "$stage/"
ln -s /Applications "$stage/Applications"
hdiutil create -quiet -volname "Sermon Studio" -srcfolder "$stage" -format ULFO "$image"
rm -rf "$stage"
echo "Application: $app"
echo "Disk image:  $image"
