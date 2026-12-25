# Admin Sermons SDK

Admin Web side of the [Sermons SDK](sermons.md). The mobile App, backend
contracts, and shared SDK rules stay in that document.

Admin Web API helper:

- `apps/admin_web/src/core/api/sermons.ts`
- Discussion guide helper:
  `apps/admin_web/src/core/api/sermon_discussion_guides.ts`

Admin capabilities:

- Create and edit sermons.
- Upload audio.
- Upload or paste prepared manuscript text.
- Upload reviewed local sermon packages containing transcript, outline, and
  Scripture references.
- Publish/unpublish sermons.
- Maintain series, topics, and Scripture reference mapping through the canonical
  sermon aggregate.
- Topic suggestions come from the backend-owned published sermon facets. Admin
  forms keep only temporary `string[]` edit state and submit topics through the
  canonical sermon create/update contracts; the browser does not persist a
  second topic catalog.
- Admin library filtering snapshots normalized criteria only when the operator
  submits them. The library pages `GET /v1/admin/sermons` with the backend's
  opaque `nextCursor`, which names the last sermon of a page (sermon date,
  then id), so sermons sharing a date are neither skipped nor repeated.
  Infinite-query page cursors belong to the query lifecycle;
  refreshes and filter changes cannot append responses by reading mutable form
  or cursor state after a request completes.
- Manual draft creation submits metadata, optional initial transcript, and
  optional review Markdown through one `POST /v1/admin/sermons/local-drafts`
  command. The Admin client must not create a partial draft and follow it with a
  second PATCH for the initial editor contents.
- The manual draft form owns a `clientRequestId` (UUID) sent with each create.
  It stays while the admin retries a failed or unanswered create and is
  replaced once a draft is created (`finishManualSermonCreate`, even when the
  admin kept editing) or the form is reset: the backend returns the draft a
  lost answer already created and refuses the same id with another draft
  (`idempotency_conflict`, `nextAction: refresh`), which reloads the library
  and gives the form a new id ([Admin SDK](admin.md#errors)).
  Audio upload sends the sermon revision and takes no id.
- Create, edit, publish, archive, assign by an existing target id, and moderate
  sermon discussion guides. A target selector and feature-specific AI draft
  action are not connected yet.

Admin sermon projections include a persisted non-negative integer `revision`.
Creation starts at revision zero. Every later metadata, status, local-package,
audio, archive, or delete mutation sends the latest value in
`x-sermon-revision`; a successful mutation increments it. A missing or malformed
header is a contract failure. A stale editor or concurrent media operation
receives `sermon_state_changed` and must refresh; clients must not automatically
retry a stale write. Public App sermon projections omit `revision`.
Changing any already published sermon requires `sermons:publish`; ready audio
cannot be removed until the sermon is returned to draft.
Admin mutation composables snapshot sermon ids, payloads, and upload files at
submission time. Late results refresh the canonical library but cannot reopen a
different sermon, clear newer form input, or replace unsaved editor content
after a status-only or media-only command.

The backend admin cleanup contract exposes
`GET /v1/admin/sermons/audio-cleanups` and
`POST /v1/admin/sermons/audio-cleanups/:cleanupTaskId/retry`. Its responses
expose task id, sermon id, reason, status,
attempt count, safe error summary, and timestamps. They never expose the
private object `storagePath`. The list is a page; `nextCursor` leads to the
rest. Listing requires `sermons:read`; retry requires
`sermons:update`, is idempotent for a succeeded task, and writes an audit log.
An audio replace/remove/delete response reflects the canonical sermon mutation;
a later object deletion failure is represented by the cleanup task instead of
turning that committed mutation into a false API failure.
The Sermons page consumes these endpoints through the typed helper and renders
the cleanup list as an operational card. It defaults to failed tasks, supports
status filtering and refresh, and invalidates only the cleanup query after a
retry so local sermon editor state is not replaced accidentally.

## Documentation Linkage

If Admin Web sermon behavior changes, update this document, `docs/api.md`, and
[sermons.md](sermons.md) when a shared rule changes.
