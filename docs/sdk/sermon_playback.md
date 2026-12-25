# Sermon Playback SDK

This document covers sermon audio playback in the App: the player session,
system media controls, saved and server playback progress, the recently
played sermon, and offline audio downloads. Sermon content, lists, search
and discussion guides are in [Sermons SDK](sermons.md); the shared media
session is the [audio playback capability](../capabilities/audio_playback.md).

## Mobile Files

- Progress repository: `apps/mobile/lib/features/sermons/data/sermon_progress_repository.dart`
- Saved position providers: `apps/mobile/lib/features/sermons/application/sermon_progress_providers.dart`;
  resume and completion thresholds and the allowed speeds:
  `apps/mobile/lib/features/sermons/domain/sermon_progress_thresholds.dart`
- Recently played sermon state: `apps/mobile/lib/features/sermons/application/recent_played_sermon_provider.dart`
- Which sermon the list puts in focus and each card's player status:
  `apps/mobile/lib/features/sermons/domain/sermon_focus.dart`
  (`pickSermonFocus`, `SermonPlayerSnapshot`), read from the session by
  `application/player/sermon_player_snapshot.dart`
- Audio engine: `apps/mobile/lib/features/sermons/data/player/sermon_audio_engine.dart`
- Offline audio state: `apps/mobile/lib/features/sermons/domain/sermon_offline_audio.dart`
  (per-sermon download state, cache stats); the download state and cache
  stats providers screens watch:
  `apps/mobile/lib/features/sermons/application/sermon_offline_audio_providers.dart`
- Offline audio cache: `apps/mobile/lib/features/sermons/data/local/sermon_audio_cache_manager.dart`,
  with `sermon_audio_cache_models.dart` (index entry),
  `sermon_audio_cache_providers.dart` (the manager provider),
  `sermon_audio_cache_store.dart` (folder and `index.json`),
  `sermon_audio_downloads.dart` (running and failed downloads, cancelling, one
  request per sermon) and `sermon_audio_transfer.dart` (the fetch) beside it.
  `main.dart` creates it with the app support directory and starts loading its
  index (and removing partial downloads) before the first screen; the provider
  has no default. A damaged index (not a JSON list of entries) is reported
  and replaced by an empty one, and the audio files in the folder are removed
  with it, since only the index maps a sermon to its file; the cache then
  works as usual. An index the device cannot read fails the load: it is
  reported once and kept on disk, and until the next App start the cache
  works as empty (sermons stream) and refuses writes. Files live
  under `<support dir>/sermon_audio/`, device-wide, not per account. Every
  write to the folder or the index (installing a finished download, removing
  one, dropping an entry whose file is gone, dropping one whose sermon's
  audio URL changed together with its file when the sermon is next played or
  downloaded, clearing all) runs one at a time
  through `SermonAudioCacheStore.inOrder`, so downloads that finish together
  are all kept and clearing waits for an install under way. A download
  cancelled before its install ends (by the member or by clearing all) or
  whose index save fails keeps nothing; a cancelled one ends cancelled even
  if storage failed too, and shows and plays as not downloaded from the tap on;
  a download tapped while it ends waits for it, then starts again.
- Offline audio actions (download, cancel, remove one, clear all):
  `apps/mobile/lib/features/sermons/application/sermon_offline_audio_actions.dart`.
  The player panel and the Mine settings page call only these; screens watch
  the download state and cache stats providers but never write to the cache
  manager. A cancel (`isSermonAudioDownloadCancelled`) is no failure. The
  cache reports device storage (also a full disk Dio wraps, an index save
  after a file went missing or the audio URL changed: the sermon streams),
  the actions the rest but
  the network, once (no audio URL, a failed removal or clear-all); screens say so.
- Playback session (application layer):
  `apps/mobile/lib/features/sermons/application/player/sermon_player_session.dart`,
  with the sleep timer, progress coordinator, scheduler, shared state
  (`sermon_playback_state.dart`), engine binding
  (`sermon_audio_engine_binding.dart`), source loader
  (`sermon_audio_source_loader.dart`), system media controls
  (`sermon_media_bridge.dart`), seeking (`sermon_playback_seeker.dart`),
  ending a playback (`sermon_playback_release.dart`)
  and progress on this device (`sermon_device_progress.dart`) beside it. The
  session provider keeps the progress repository it first used, so the final
  position save during dispose never reads through a disposed `ref`.

## SDK Rules

- Sermon playback must go through `SermonPlayerSession`, not directly through widgets.
- `SermonPlayerSession` must use the audio playback capability so Android notification controls, iOS Control Center / lock screen controls, headset buttons, interruption handling, completion state, and App UI share one playback state.
- System media commands reach the session, never the audio engine:
  `SermonMediaBridge` (`application/player/sermon_media_bridge.dart`, the
  sermon counterpart of `BibleTtsMediaBridge`) is the shared media session's
  delegate. Play resumes through `togglePlayback` (account ownership,
  restarting a completed sermon, the sleep timer's volume); pause saves like
  the App's pause; the scrubber and the 15-second skips are user seeks the
  session saves; stop, and Bible reading aloud taking the controls, pause and
  save. `JustAudioSermonAudioEngine` only plays audio and never touches the
  media session.
- The session shows the sermon on the system controls when it starts
  playback for the owning account, and takes it off on an account change
  (`releaseForAccountChange`, before the engine pauses), when another sermon
  replaces it, when the sermon has no audio, and on dispose. After a sign-out the lock screen shows nothing,
  so its buttons cannot resume the previous member's sermon.
- Local progress and the recently played sermon are kept per account
  (`account_key`; the recent sermon under `sermon_recent_played_id:<account>`)
  so a different person signing in on the device does not resume or see
  someone else's listening.
- Playback belongs to the account that started it: the account signed in
  when the source loaded (`SermonPlaybackState.accountKey`). Every local
  read and save, the recently played sermon, and each server report and
  fetch name that account (`forAccount:`), whoever uses the App by the time
  they run. A report or fetch is not sent once the current identity is
  another account, because its credentials must not carry this progress and
  the previous token may already be revoked. Server progress is written
  locally only while its account still owns the playback, so a reply that
  arrives after an account change is dropped.
- When the account changes mid-playback, the player session drops the
  playback's owner before it pauses the engine, saves the position to that
  owner and unloads the source. Without an owner the session ignores the
  engine's positions (just_audio reports one for that pause) and saves
  nothing, not even on dispose; the next play loads the new account's own
  position.
- Progress is saved locally with an update timestamp and synchronized through
  `GET/POST /sermons/:sermonId/progress`. The App sends both the valid member
  token when available and its installation `X-External-User-Id`; the backend
  gives member identity precedence; both come from `currentIdentityProvider`.
- Sermon list cards and the focus card watch the saved position through
  `sermonSavedPositionProvider`, a Drift watch of the current account's local
  progress (`SermonProgressRepository.watchSavedPosition`). While it
  re-subscribes after a sign-in change it reads no position (`memberValueFor`),
  never the previous account's. A save, a
  completion clear or newer server progress written by the player shows
  there on its own, so returning from playback never leaves stale progress
  and the presentation layer keeps no second copy of it.
- Progress restore compares local and server `updatedAt`. A newer server record
  is applied locally, while network failure or an older server record cannot
  replace newer offline progress.
- Local progress does not fail to save or read on its own, so
  `SermonDeviceProgress` reports a failure and never throws: saves run
  unawaited from engine events and timers, a position that cannot be read
  plays from the start, and the next save writes the latest one again.
- A source the engine cannot load (no network, media it cannot play) shows
  the sermon as unavailable with a retry and is not reported. Any other load
  failure shows the same retry and goes to `reportUnlessExpected`, which
  skips a failed session restore its owner already reported.
- just_audio reports a failure of the loaded audio while it plays (the
  network dropping mid-stream) only on its `errorStream`; the player goes
  idle and still says it plays. `SermonAudioEngine.errorStream` passes it on,
  and the engine binding stops playback, saves the position and shows the
  unavailable state with a retry that reloads and resumes there. It is an
  ordinary failure and is not reported.
- just_audio also keeps saying it plays after a sermon reaches its end, until
  it is paused. The engine binding treats a finished sermon as not playing
  and pauses the engine, so the final progress is saved and reported once
  and one tap, or play on the lock screen, plays it again from the start.
- The backend owns duration bounding and completion derivation. Clients report
  position and completion evidence but do not own canonical completion state.
- System pause or playback completion must save/report progress the same way as App UI pause.
- Before switching audio sources, the player pauses the engine, because
  just_audio plays a source loaded while it is playing, and saves the previous
  sermon's local position under the previous sermon id, then reports it
  remotely in the background. The next sermon plays only when the listener
  starts it; opening its detail page does not. That pause must not write the
  previous position under the next sermon.

## App List Playback

- In the recent list (see [Sermons SDK](sermons.md)) a focus card above the
  other recent cards shows one sermon, chosen by `pickSermonFocus`; the
  cards leave that sermon out (`SermonFocus.othersIn`):
  1. the sermon in the player session, while it plays or is paused, with
     live progress and Pause or Resume;
  2. else the account's recently played sermon while its saved position is
     resumable (`SermonProgressThresholds`), "Continue listening" with
     Continue;
  3. else the newest sermon, "Latest sermon" with Play, or Play again when
     the session finished it or its saved position is inside the completion
     tail;
  4. no sermons, no card. A month, a search or a filter hides it.
  A sermon without audio says so and its button opens the notes (the detail
  page). Tapping the card opens the detail page; nothing plays on its own.
- Paused means the session holds the sermon's loaded source, not playing,
  not completed and without a load error, at a position past zero, and the
  sermon is the account's recently played one. Opening a detail page loads
  its sermon into the session but does not make it paused or focused.
- The card's button plays through `SermonListActions.togglePlayback`:
  `SermonPlayerSession.update(sermon:)`, then `togglePlayback()`, the detail
  page's own path (progress restore, recently played sermon, media session,
  account ownership). It does not play when the source fails to load; the
  card then shows the failure with a retry (`retryPlayback`, after
  `restoreSessionForRefresh`) that reloads and plays. No SnackBar.
- Each list card shows Playing or Paused for the session's sermon
  (`SermonPlayerSnapshot.statusOf`, the same rule), otherwise "Listened N
  min" while its saved position is resumable.
- Completion clears the saved position, and no completed flag is stored, so
  after an App restart a finished latest sermon shows Play, not Play again.
- The detail page's player shows one line instead of the player when the
  sermon has no audio (`Sermon.hasAudio`); every state of a sermon with
  audio (preparing, loading, ready, saved offline, a load error with retry)
  keeps the full player.

## Documentation Linkage

If sermon playback SDK behavior changes, update:

- `docs/sdk/sermon_playback.md`
- `docs/capabilities/audio_playback.md`
- `docs/api.md` for the sermon progress endpoints
