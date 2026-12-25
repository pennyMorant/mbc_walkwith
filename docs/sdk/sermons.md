# Sermons SDK

This document covers sermon listing, details, transcripts, search, series, speakers, topics, discussion guides, and Scripture-linked discovery.
Audio playback, playback progress and offline audio are in
[Sermon Playback SDK](sermon_playback.md).

## Mobile Files

- Domain: `apps/mobile/lib/features/sermons/domain/sermon.dart`
- Discussion guide domain: `apps/mobile/lib/features/sermons/domain/sermon_discussion_guide.dart`
- DTO: `apps/mobile/lib/features/sermons/data/dto/sermon_dto.dart`, with the
  field readers in `sermon_json_reader.dart`
- Discussion guide DTO: `apps/mobile/lib/features/sermons/data/dto/sermon_discussion_guide_dto.dart`
- Repository: `apps/mobile/lib/features/sermons/data/sermons_repository.dart`
  (repository and data source providers), with `sermons_repository_contract.dart`,
  `remote_sermons_repository.dart`, and `cached_sermons_repository.dart` beside it.
- Read providers: `apps/mobile/lib/features/sermons/application/sermon_providers.dart`
  (list, detail, discovery facets, Scripture recommendations), keyed by
  `domain/sermon_list_request.dart` and `domain/sermon_recommendation_request.dart`
- Local cache: `apps/mobile/lib/features/sermons/data/local/sermons_local_data_source.dart`
  (Drift sermon rows, outlines, topics), with per-account playback positions in
  `sermon_local_progress_store.dart`
- List actions: `apps/mobile/lib/features/sermons/application/sermon_list_actions.dart`
  (pull-to-refresh fetches into the cache, then reloads the list with the
  action's own `Ref`; the focus card's play and retry, see
  [Sermon Playback SDK](sermon_playback.md#app-list-playback))
- Discussion guide repository: `apps/mobile/lib/features/sermons/data/sermon_discussion_guide_repository.dart`
- Discussion guide provider: `apps/mobile/lib/features/sermons/application/sermon_discussion_guide_provider.dart`
- Discussion reply action: `apps/mobile/lib/features/sermons/application/sermon_discussion_actions.dart`
- Remote API: `apps/mobile/lib/features/sermons/data/remote/api_sermons_remote_data_source.dart`
- UI: `apps/mobile/lib/features/sermons/presentation/`. Screens import
  `application/` and `domain/`, not `data/`; the one exception is the sermon
  AI question sheet, a one-shot answer listed in
  `tools/scripts/mobile_presentation_data_reads.mjs`.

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
- Detail fetches must treat backend `sermon_not_found` or 404 as authoritative: delete local cached detail and return empty rather than exposing stale unpublished content.
- Network-only detail failures may fall back to cached published sermon data.
- Successful sermon list/recommendation responses use the shared collection
  envelope `data: { items: [...] }`; sermon lists also include `nextCursor`.
  The list is ordered by sermon date, then id, newest first; `nextCursor`
  names the page's last sermon and is sent back unchanged as `cursor` for the
  next page. Clients never build a cursor from a sermon date.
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
- A response longer than the contract's 5000 (trimmed, UTF-16) is refused
  before sending (`sermonDiscussionResponseLimit`,
  [Errors](errors.md#app-form-text-limits)); the response sheet shows that
  and any failure inside itself, not in a SnackBar behind it.
- `SermonDiscussionActions.submitResponse` sends the sheet's `SubmissionId` as
  `clientRequestId`: a retry keeps it and gets the first answer back
  ([Errors](error_codes.md#form-submission-ids)).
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
- The sermons tab builds its request with `SermonListRequest.forTab`, which
  has three modes:
  - Recent (the default: no search, filter or chosen month): no date range
    and `limit: SermonListRequest.recentLimit` (4), so the newest four by
    `sermonDate`, the backend's and the cache's order. `isRecent` names this
    request; the tab shows the focus card only for it, and the cards under
    it leave out the focus card's sermon (`SermonFocus.othersIn`). A recent
    page is upserted into the cache but, having no date range, never
    reconciles a cached month.
  - A chosen month: that month's `from`/`to` with the default limit.
  - Search or a filter: no date range, whatever month was chosen.
  The date button reads Recent until a month is chosen. The month sheet's
  leading "Recent sermons" option (`showPeriodSelectorSheet`'s optional
  `leadingOption`; Life passes none) and the clear button beside a chosen
  month return to Recent. The date button (with its drop-down arrow) is the
  only way to the month sheet. A chosen month without sermons says so and
  offers "Back to recent sermons"; an empty recent list names no month and
  offers no month action. Both stay pull-to-refresh.
- Discovery reads canonical sermon data directly. There is no current search
  index, reindex operation, or index-specific SDK error. Public status filtering
  remains backend-owned, while SDKs distinguish transport fallback from malformed
  contract failures.

## Sermon Playback SDK

The player session, system media controls, saved and server progress, the
recently played sermon and offline audio are in
[Sermon Playback SDK](sermon_playback.md).

## Admin Sermons SDK

The Admin Web sermon helpers, revision contract, and audio cleanup endpoints
are in [Admin Sermons SDK](sermons_admin.md).

## Documentation Linkage

If sermon SDK behavior changes, update:

- `docs/sdk/sermons.md`
- `docs/sdk/sermon_playback.md` when playback, progress or offline audio
  behavior changes
- `docs/sdk/sermons_admin.md` when Admin Web sermon behavior changes
- `docs/api.md`
- `docs/local_sermon_processing.md` when local workflow changes
