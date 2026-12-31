# Sermon Studio

Sermon Studio is an offline workstation tool for church-owned sermon media:

```text
local video or audio, or the church's own YouTube video
-> extract a standard M4A audio file
-> transcribe locally with faster-whisper
-> write local transcript files
-> church staff review, then send it to the church's backend with one press
```

Sending is optional: without `church.api_base_url` in the configuration the tool
calls no backend, and the files are uploaded by hand through the Admin Web.
It does not generate sermon summaries, outlines, or Scripture references.

## Install

```sh
cd apps/sermon_studio
python3 -m venv .venv
source .venv/bin/activate
pip install -U pip
pip install -e .[local]
cargo build --release --manifest-path desktop/Cargo.toml   # the window
```

FFmpeg and FFprobe must be installed separately and available on `PATH`. Python
3.12 to 3.14: `onnxruntime`, which faster-whisper needs, has no package for 3.15
yet.

## Configure

```sh
cp config.example.yaml config.yaml
```

Use `config.fedora44.example.yaml` for the church Fedora workstation.

## Hardware

With `device: "auto"` transcribing takes the fastest there is
(`sermon_studio/hardware.py`):

| Computer | Transcribes on |
|---|---|
| Mac with Apple Silicon | its graphics chip |
| Windows or Linux with an NVIDIA card | the card; needs cuBLAS 12: the CUDA toolkit, or `pip install -e .[local,nvidia]` |
| Linux with an AMD card | the card, after the steps in the [Fedora guide](docs/fedora44_workstation.md#amd-graphics-card); tried with an RX 9070 XT |
| Any other | the processor, one thread for each real core |

When a card fails, for want of memory or a library, the next choice goes on by
itself and the log tells why. `sermon-studio doctor` names what will be used.
FFmpeg only handles sound here, which takes no graphics card.

## Send to the church

Set `church.api_base_url` to the backend's address with its version, such as
`https://api.example.org/v1`. Below the transcript the window then shows the
title, speaker and date, and **Send as Draft** and **Publish**. Both send the
sound, the corrected transcript, the cover and the length.

- Title, speaker and date are read from the cover by the Mac itself. On another
  system only the date is known. Look them over: ornate type can be misread.
- The first time it asks for an Admin Web account. The password is used once and
  not kept; the session stays in the system's keychain. What the account may do
  the backend decides, and it audits every change as it does for the Admin Web.
- Sending again updates the same sermon. `sent_sermon.json` in the output folder
  remembers which one it is; it holds no secret. Another recording with the same
  file name, told by its length, is a new sermon.
- Publishing tells the members' Apps, as it does from the Admin Web.

## Transcribe while OBS streams

The text of a service is ready when its stream ends:

1. Once: in OBS, Settings > Output, choose the folder for recordings, and under
   Settings > General switch on *Automatically record when streaming*. MKV is
   best: a power cut does not spoil it.
2. Before or during the stream press **Transcribe Live** beside that folder. It
   waits until OBS records, catches up when it was started late, and shows the
   text minute by minute. OBS and the stream are not touched: only the file on
   this computer is read.
3. Half a minute after the recording ends it opens by itself. Set where the
   sermon starts and ends and press **Extract and Transcribe**. The text is only
   cut out, which takes seconds.

What was heard is kept in `with_obs` in the work folder, for this recording,
model and language. With another model, or where the recording was not heard to
the end, the sermon is transcribed as usual. A pause of more than half a minute
counts as the end.

## Commands

```sh
sermon-studio doctor --config config.yaml

sermon-studio process \
  --config config.yaml \
  --source-file "/path/to/sunday-service.mp4"

sermon-studio process \
  --config config.yaml \
  --source-file "/path/to/sunday-service.mp4" \
  --output-dir "/path/to/sermon-output"

sermon-studio process \
  --config config.yaml \
  --source-file "/path/to/sunday-service.mp4" \
  --start "12:30" \
  --end "42:00"

sermon-studio gui --config config.yaml
```

The window also takes the link of a YouTube video: it downloads the sound,
without signing in, and opens it as the recording. Use it for the church's own
videos, public or unlisted; a private one must be set to Unlisted first. An
ended stream can be fetched at once. There is no picture.
Files go to `downloads` in the work folder. YouTube changes often: when
downloads start to fail, run `pip install -U 'yt-dlp[default]'`. It needs Node,
Bun or Deno.

`--start` and `--end` accept seconds, `MM:SS`, or `HH:MM:SS`. Start defaults
to `00:00:00`; an omitted end processes through the end of the source. The GUI
provides equivalent start/end controls and a `Use Media End` action. Its output
field selects a parent directory; each recording receives a source-specific
child directory so one sermon cannot overwrite another.

The window (`desktop/`, Rust and [gpui-kit](https://gpui-kit.com)) also provides media preview, timeline seeking,
start/end capture from the current playback position, model and language
selection, real processing progress, cancellation, transcript review, and a
recent-recordings list. User preferences are stored under
`$XDG_CONFIG_HOME/mbc-sermon-studio` (or `~/.config/mbc-sermon-studio`).

The progress of a run is the sound itself: the waveform of the chosen part
turns to the accent colour as far as it was heard, and the bars being heard
move. While the speech model loads a ripple runs along it. A sound has no
picture; the picture shows only for a video from the disk. On a Mac the window
follows macOS 27: its panes and buttons are the system's Liquid Glass
(`desktop/src/glass.rs`), it is light or dark and takes the accent colour, and it
follows Increase Contrast, Reduce Transparency and Reduce Motion (`look.rs`,
`run_progress.rs`). Before macOS 26, and on Windows and Linux, the panes are
plain fills.

The window does no work of its own. It starts `sermon-studio bridge ...` for
each request and reads one JSON object a line (`sermon_studio/desktop_bridge.py`,
`desktop/src/engine.rs`). Closing the window, or Cancel, closes the input of a
running process, which then stops. The preview is decoded by FFmpeg.

## Tests

```sh
python -m pytest tests                  # needs pytest
cd desktop && cargo test                # clicks through the window, without a screen
cd desktop && cargo test -- --ignored   # plays a silent recording; needs FFmpeg
```

`desktop/tests/window.rs` says how to run it on the real transcription and keep
pictures of each step.

## Mac Application

```sh
CHURCH_API=https://api.example.org/v1 ./tools/build_mac.sh
```

makes `dist/Sermon-Studio-<version>.dmg` for a Mac with Apple Silicon and macOS
14 or later. Python, FFmpeg (built from its source, LGPL) and the YouTube
downloader are inside; the other Mac needs nothing installed. Deno, which the
downloader needs for YouTube's pages (40 MB), comes with the first video. Python packages
are pinned with checksums in `packaging/mac/requirements.txt`.

- To install, open the image and drag Sermon Studio to Applications.
- It is not signed with an Apple developer account, so macOS refuses the first
  start: System Settings > Privacy & Security > **Open Anyway**. `SIGN_AS` names
  a certificate for the build when there is one; notarizing is not done here.
- The first start downloads the speech model, 1.6 GB, and shows how far it is. A
  broken download goes on where it stopped, and the checksum is compared. After
  that transcribing needs no internet.
- Settings: `~/Library/Application Support/Sermon Studio/config.yaml`. Results:
  `~/Movies/Sermon Studio`. The model: `~/.cache/sermon-studio/models`.
- YouTube changes often. When downloads begin to fail, lock newer packages as
  the script says, and build again.

## Linux Bundle

Build the portable x86_64 bundle on a Linux x86_64 host with Rust:

```sh
./tools/build_linux.sh
```

`PYTHON=python3.14` before it names another Python than the system's; Fedora 45
needs that. The result is `dist/sermon-studio/` (400 MB); it transcribes on the
processor or an NVIDIA card, not on an AMD one. `packaging/mbc_sermon_studio.desktop`
is a menu entry for a `sermon-studio` on `PATH`. FFmpeg and FFprobe remain system
dependencies. The speech model is downloaded on first use.

## Outputs

```text
sermon_audio.m4a       audio for manual Admin Web upload
cover.jpg              the video's cover, when it was downloaded from its link
transcript.txt         plain transcript
transcript.md          review-friendly transcript
transcript.srt         timestamped subtitles
processing_info.json   source, audio, checksum, and transcription metadata
```

The temporary Whisper WAV is removed after transcription. The source video is
never copied into the output directory. For a selected range, the M4A and SRT
start at `00:00:00`; `processing_info.json` records the original source start
and end positions.

## Manual Publishing Boundary

Church staff review and correct the transcript, open the sermon editor in Admin
Web, drop `sermon_audio.m4a`, the reviewed text and `cover.jpg` into a new
sermon, enter title, speaker and date, and publish.

See [Local Sermon Processing](../../docs/local_sermon_processing.md) and the
[Fedora workstation guide](docs/fedora44_workstation.md).
