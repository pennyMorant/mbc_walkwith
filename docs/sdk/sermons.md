# Sermons SDK

This document covers sermon listing, details, audio playback, transcripts, progress reporting, search, series, speakers, topics, and Scripture-linked discovery.

## Mobile Files

- Domain: `apps/mobile/lib/features/sermons/domain/sermon.dart`
- Discussion guide domain: `apps/mobile/lib/features/sermons/domain/sermon_discussion_guide.dart`
- DTO: `apps/mobile/lib/features/sermons/data/dto/sermon_dto.dart`, with the
  field readers in `sermon_json_reader.dart`
- Discussion guide DTO: `apps/mobile/lib/features/sermons/data/dto/sermon_discussion_guide_dto.dart`
- Repository: `apps/mobile/lib/features/sermons/data/sermons_repository.dart`
  (providers), with `sermons_repository_contract.dart`,
  `remote_sermons_repository.dart`, and `cached_sermons_repository.dart` beside it.
- Local cache: `apps/mobile/lib/features/sermons/data/local/sermons_local_data_source.dart`
  (Drift sermon rows, outlines, topics), with per-account playback positions in
  `sermon_local_progress_store.dart`
- List refresh action: `apps/mobile/lib/features/sermons/application/sermon_list_actions.dart`
  (pull-to-refresh fetches into the cache, then reloads the list with the
  action's own `Ref`)
- Discussion guide repository: `apps/mobile/lib/features/sermons/data/sermon_discussion_guide_repository.dart`
- Discussion reply action: `apps/mobile/lib/features/sermons/application/sermon_discussion_actions.dart`
- Progress repository: `apps/mobile/lib/features/sermons/data/sermon_progress_repository.dart`
- Recently played sermon state: `apps/mobile/lib/features/sermons/application/recent_played_sermon_provider.dart`
- Audio engine: `apps/mobile/lib/features/sermons/data/player/sermon_audio_engine.dart`
- Offline audio cache: `apps/mobile/lib/features/sermons/data/local/sermon_audio_cache_manager.dart`,
  with `sermon_audio_cache_models.dart`, `sermon_audio_cache_providers.dart`,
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
  (`sermon_media_bridge.dart`), seeking (`sermon_playback_seeker.dart`)
  and progress on this device (`sermon_device_progress.dart`) beside it. The
  session provider keeps the progress repository it first used, so the final
  position save during dispose never reads through a disposed `ref`.
- Remote API: `apps/mobile/lib/features/sermons/data/remote/api_sermons_remote_data_source.dart`
- UI: `apps/mobile/lib/features/sermons/presentation/`

## Backend and Contracts

- Contracts: `packages/api_contracts/src/sermons.ts`
- Discussion guide contract: `packages/api_contracts/src/sermon-discussion-guides.ts`
- Public routes: `backend/src/modules/sermons/sermon.routes.ts`
- Discussion guide routes: `backend/src/modules/sermon-discussion-guides/`
- Admin routes: `backend/src/modules/admin/sermons/`
- Admin discussion guide routes: `backend/src/modules/admin/sermon-discussion-guides/`
- Service: `backend/src/modules/sermons/sermon.service.ts`
- Audio storage: `backend/src/modules/sermons/sermon-audio-storage.service.ts`

## SDK Rules

- Published sermons should have ready audio according to backend publish rules.
- Public sermon list, recommendation, and detail responses use the public sermon
  projection. They never include admin-only `reviewMarkdown` or
  `processingMetadata` fields.
- `sermonDate` is a strict `YYYY-MM-DD` calendar date in create, update, import,
  admin, and public contracts.
- Backend audio streaming must support HTTP byte ranges used by native Android
  and iOS players, including `bytes=N-M`, `bytes=N-`, and `bytes=-N`; invalid
  ranges must fall back safely instead of crashing the stream.
- UI must still show a clear unavailable state for legacy cache, partial data, or media failures.
- Transcript and outline are admin-uploaded or admin-generated content.
- Cached sermon outlines and topics preserve API array order with ascending
  `position`; schema upgrades may discard these child caches and refetch them,
  but must not clear sermon playback or user-owned study state.
- Audio URLs may be relative to API base URL and must be normalized by DTO parsing.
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
  (`releaseForAccountChange`, before the engine pauses), when the sermon has
  no audio, and on dispose. After a sign-out the lock screen shows nothing,
  so its buttons cannot resume the previous member's sermon.
- Detail fetches must treat backend `sermon_not_found` or 404 as authoritative: delete local cached detail and return empty rather than exposing stale unpublished content.
- Network-only detail failures may fall back to cached published sermon data.
- Successful sermon list/recommendation responses use the shared collection
  envelope `data: { items: [...] }`; sermon lists also include `nextCursor`.
  Successful detail responses use `data: {}`. Missing or malformed
  `data.items` is a contract failure, not an empty sermon result, and the
  removed array-shaped `data: []` envelope must not be restored.
- Cached sermon fallback is limited to transport/backend `ApiError` failures.
  DTO or envelope `FormatException` failures must remain visible so contract
  drift cannot be hidden by stale local data.
- Public sermon DTO parsing requires the current `publicSermonSchema` fields,
  closed locale/status/audio enums, canonical `sermonDate`, non-negative
  duration and offsets, typed nested lists, and ordered ISO timestamps. The App
  does not accept the removed `date` alias or derive duration from processing
  metadata that is not part of the public projection.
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
- Sermon list cards and the resume banner watch the saved position through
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
- The backend owns duration bounding and completion derivation. Clients report
  position and completion evidence but do not own canonical completion state.
- System pause or playback completion must save/report progress the same way as App UI pause.
- Before switching audio sources, the player saves the previous sermon's local
  position under the previous sermon id, then reports it remotely in the
  background. Native pause events emitted by source replacement must not write
  the previous position under the next sermon.
- Scripture references may link into the Bible reader.
- Scripture recommendations with a chapter context return only sermons whose
  structured references match that chapter; exact verse matches rank first.
  Book-wide fallback is allowed only when the request omits `chapter`. Remote,
  in-memory, and cached recommendation implementations must keep this rule.
- Sermon AI Q&A must use the backend member AI API and treat responses as
  temporary study help, not sermon source content.
- Sermon discussion guides are separate feature-owned material linked by
  `sermonId`; they must not copy sermon transcript, audio metadata, or sermon
  source content.
- Admin discussion guide routes use the complete guide schema. The public App
  route uses `publicSermonDiscussionGuideSchema`, projected at the Backend
  service boundary, requires `published/public/null audienceId`, and never
  returns Admin-only `generatedMetadata`.
- App sermon detail may show a published discussion guide after the sermon
  player controls. Missing guide responses are treated as "no guide" rather
  than as a sermon detail failure.
- App discussion guide DTOs strictly require the public envelope, required
  fields, nested item types, supported enums, and ISO timestamps. Malformed
  payloads throw `FormatException` and render a retry state; they must not be
  converted to an empty object, empty guide, or missing-guide state.
- Guide status and audience, question type, response status and user type are
  enums whose wires live in `data/dto/sermon_discussion_wire.dart`. The public
  DTO parses the full contract, then rejects anything but published/public;
  the response write serializes `private` through its wire.
- Discussion responses default to private and may use member auth or
  `X-External-User-Id` for low-sensitivity guest ownership.
- The current App response route accepts only a published public guide and a
  private response. Admin response listing is server-forced to
  `shared_with_group`; clients cannot request private response content, and the
  hide action rejects private response ids.
- Discussion guide create/update clients submit status intent only. Backend
  enforces `new -> draft/review`, review-before-publish, published content lock,
  archived restoration through draft, publishable material, published sermon,
  non-empty prayer prompts, audience target shape, and scoped group/course/
  discipleship target existence on create, target change, and publication.
  Admin status options and locked fields are UX affordances, not transition
  authority. A removed target does not prevent moving an old guide to review or
  archived.
- The current App API exposes only published public guides. A valid scoped
  target reference does not grant App access; scoped member authorization and
  read routes are not implemented yet.
- Discussion guide questions, action steps, and prayer prompts are capped at 50
  items. Question ids and action-step ids are unique within their own lists.
  Backend persisted JSON parsing and App public DTO parsing both fail visibly on
  duplicate, oversized, or malformed structures; neither layer filters bad
  items into an apparently valid empty result.
- Search and discovery results must only include published sermons visible to the current actor.
- `GET /sermons/facets` returns published-only speaker, series, and topic
  catalogs. `GET /sermons` accepts exact `speaker`, `series`, and `topic`
  filters in addition to text and Scripture queries.
- The App reads facets through `SermonsRepository`, shows one exact selection
  per facet, and includes active filters in `SermonListRequest`. A transport
  failure may derive facet suggestions from cached sermons; malformed facet
  payloads remain visible contract failures.
- Canonical sermon search covers title, speaker, series, topics, primary
  reference, summary, transcript, and structured Scripture reference text.
  Offline search must preserve the same field semantics.
- Successful unfiltered pages are upserted into the local Drift cache. A
  bounded month may remove stale cached rows only when the returned page is
  provably complete; paginated or search results must never replace unrelated
  cached months. Detail lookup and offline Scripture recommendations query all
  matching cached rows rather than the default list limit.
- Cached sermon topics are normalized in `local_sermon_topics`. Offline list
  fallback applies the same case-insensitive exact speaker, series, and topic
  semantics. Search or filtered responses are never allowed to reconcile a
  complete cached month.
- Discovery reads canonical sermon data directly. There is no current search
  index, reindex operation, or index-specific SDK error. Public status filtering
  remains backend-owned, while SDKs distinguish transport fallback from malformed
  contract failures.

## Admin Sermons SDK

The Admin Web sermon helpers, revision contract, and audio cleanup endpoints
are in [Admin Sermons SDK](sermons_admin.md).

## Documentation Linkage

If sermon SDK behavior changes, update:

- `docs/sdk/sermons.md`
- `docs/sdk/sermons_admin.md` when Admin Web sermon behavior changes
- `docs/api.md`
- `docs/local_sermon_processing.md` when local workflow changes
