# Local Sermon Processing Workflow

Status: active
Audience: sermon operators, Admin Web, backend maintainers

## Goal

Historical sermons may exist only as video. The workstation prepares assets for
manual review and upload:

```text
church-owned video or audio
-> inspect media and select its audio stream
-> validate the optional source start/end range
-> export standard M4A audio
-> create a temporary Whisper WAV
-> transcribe locally
-> export TXT, Markdown, SRT, and processing metadata
-> operator reviews and sends it as a draft or publishes it
```

The workstation is a client of the admin API: it signs in with a co-worker's
account and has no rights of its own. Without a configured backend address it
stays offline and the operator uploads through Admin Web.

## Ownership

Sermon Studio verifies the source, extracts AAC audio into an M4A container,
transcribes with faster-whisper, exports review files, records checksums, and
removes temporary transcription audio.

The operator may process the complete source or select start/end positions to
remove pre-service and post-service material. The selected range is the single
input for both extraction and transcription. Output audio and SRT timestamps
start at zero; processing metadata retains the source positions.

The church operator confirms publication rights, corrects the transcript,
checks the title, speaker and date read from the cover, and sends the sermon as a
draft or publishes it.

Admin Web and the backend own authentication, authorization, canonical sermon
content, draft state, audit, storage, and publication.

## Local Output Contract

```text
sermon_audio.m4a
transcript.txt
transcript.md
transcript.srt
processing_info.json
```

`processing_info.json` contains source and output checksums, duration, selected
audio stream information, encoding settings, detected language, model source,
segment count, and selected source start/end positions. It contains no
credential, member data, or publish token.

## Failure Rules

- Missing sources fail before FFmpeg starts.
- Media without an audio stream fails with a clear local error.
- Start must be inside the media; end must be after start and no later than the
  media end. A sub-second duration rounding difference is clamped.
- FFmpeg writes to a temporary file and only replaces a final output after a
  non-empty result is confirmed.
- Failed extraction removes its partial output.
- The temporary Whisper WAV is removed after success or transcription failure.
- Audio, transcript, subtitles, and metadata are staged together. A failed rerun
  leaves the previous complete output set unchanged.
- A failed run never uploads, publishes, or mutates backend data.
- Sending is safe to repeat. The ids of a send are kept in `sent_sermon.json`
  before they are used, so a lost answer makes no second sermon. A sermon is
  published only after its sound is stored.

## Manual Admin Flow

```text
operator opens sermon editor
-> drops sermon_audio.m4a, the reviewed text and cover.jpg into "New sermon"
-> fills in title, speaker, and date, and creates the draft
-> checks it and publishes
```

## Send From The Workstation

`church_api.py` uses the routes Admin Web uses: sign in or refresh, cover image,
draft create or update, audio upload, publish. The backend stays the authority on
permissions, publication and audit.

- The password goes through standard input to one request and is not stored. The
  rotating refresh token is kept in the system keychain by the window.
- Only HTTPS addresses are accepted, or this computer; redirects are refused.

## Privacy And Copyright

- Process only church-owned or properly licensed recordings.
- Keep source media and generated files on church-controlled storage.
- Human-review names, theological terms, and Scripture references.
- Do not process private counseling, prayer, or confidential recordings here.
