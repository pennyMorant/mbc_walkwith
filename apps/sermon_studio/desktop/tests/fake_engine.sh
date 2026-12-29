#!/bin/sh
# Answers as `sermon-studio` does, without transcribing.
case "$1 $2" in
  "bridge describe") echo '{"event": "described", "model": "medium", "language": "zh", "ffmpeg": "ffmpeg", "church": "http://localhost/v1", "obs_dir": "/tmp"}' ;;
  "bridge probe") echo '{"event": "probed", "duration_seconds": 3.0, "audio_codec": "aac", "channels": 2}' ;;
  "bridge download")
    echo '{"event": "stage", "name": "downloading"}'
    case "$*" in
      *right-link*) : > "$DOWNLOADED"; echo "{\"event\": \"downloaded\", \"path\": \"$DOWNLOADED\"}" ;;
      *) echo '{"event": "failed", "detail": "This is no link to one YouTube video."}' ;;
    esac ;;
  "bridge save-transcript") cat > "$SAVED_TRANSCRIPT"; echo '{"event": "saved"}' ;;
  "bridge details") echo '{"event": "details", "title": "主耶稣必快来", "speaker": "示例讲员", "date": "2026-12-27"}' ;;
  "bridge sign-in")
    case "$(cat)" in
      *right-word*) echo '{"event": "signed_in", "refresh_token": "first", "name": "Co-worker"}' ;;
      *) echo '{"event": "failed", "detail": "Invalid admin credentials."}' ;;
    esac ;;
  "bridge send")
    read -r asked; echo "$asked" >> "$SENT_SERMONS"
    echo '{"event": "stage", "name": "sending"}'
    echo '{"event": "signed_in", "refresh_token": "next", "name": "Co-worker"}'
    echo '{"event": "progress", "value": 100}'
    case "$asked" in
      *'"publish":true'*) echo '{"event": "sent", "published": true}' ;;
      *) echo '{"event": "sent", "published": false}' ;;
    esac ;;
  "bridge fetch-model")
    echo '{"event": "stage", "name": "downloading_model"}'
    echo '{"event": "progress", "value": 40}'
    sleep 2
    echo '{"event": "model_ready"}' ;;
  "bridge follow-obs")
    echo '{"event": "stage", "name": "waiting_for_obs"}'
    echo '{"event": "stage", "name": "following_obs"}'
    echo '{"event": "heard", "seconds": 60, "text": "神爱世人"}'
    sleep 1
    echo '{"event": "heard", "seconds": 120, "text": "甚至将他的独生子赐给他们"}'
    : > "$DOWNLOADED"; echo "{\"event\": \"stream_ended\", \"path\": \"$DOWNLOADED\"}" ;;
  "bridge process")
    echo '{"event": "stage", "name": "transcribing"}'
    echo '{"event": "progress", "value": 60}'
    echo "{\"event\": \"log\", \"text\": \"asked: $*\"}"
    case "$*" in
      # Until the window closes the input.
      *"--start 1 "*) cat > /dev/null; echo '{"event": "cancelled"}' ;;
      *) echo '{"event": "stage", "name": "completed"}'
         echo '{"event": "progress", "value": 100}'
         echo '{"event": "done", "output_dir": "/tmp", "transcript": "神爱世人"}' ;;
    esac ;;
esac
