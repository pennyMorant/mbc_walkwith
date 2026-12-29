# Admin Life SDK

Admin Web side of church life. What the App requests is in the
[App SDK](../../packages/app_sdk/reference/life.md); the business rules are in
[Church Life Publishing](../features/church_life_publishing.md) and
[Event Registration](../features/event_registration.md).

Admin Web API helper:

- `apps/admin_web/src/core/api/life_posts.ts`
- `apps/admin_web/src/core/api/event_recaps.ts` (an event's recap: read, save,
  publish, unpublish; every write sends `expectedRevision`)

Admin capabilities:

- Create and edit life posts.
- A new post's form owns a `clientRequestId` (UUID) sent with the create, never
  with an update. It stays while the admin retries a failed or unanswered save
  and is new when the form resets: the backend returns the post a lost answer
  already created and refuses the same id with another post
  (`idempotency_conflict`, `nextAction: refresh`), which reloads the list and
  gives the form a new id ([Admin SDK](admin.md#errors)).
- Image upload sends its `clientRequestId` in the query; choosing the same
  file again after a failed upload sends the same id ([Media SDK](media.md)). The answer fills the form only
  while it still shows the post the file was chosen for: once another post
  opens or the drawer closes, the upload, its progress and its error stay out
  of the form. A save of the same post meanwhile does not drop it.
- Set display priority through `sort` presets: normal `0`,
  important `50`, and very important `100`.
- Configure registration settings.
- List registrations with `life_posts:update` because attendee names, emails,
  notes, and check-in state are privacy-sensitive.
- Registration list responses expose canonical `items`, `total`, `limit`, and
  `offset`; clients page through the API instead of slicing one local response.
  The backend orders registrations by time, then id, so each numbered page is
  a slice of one order.
- Admin filters apply through the shared filter bar: a select applies when
  chosen and text applies once typing pauses, never a request per keystroke. List and mutation failures remain visible in the
  registration workspace.
- Add manual registration. Each form submission sends a `clientRequestId`
  (UUID) that stays while the admin retries a failed or unanswered save and is
  replaced when the form resets (after success, or when it opens again): the
  backend returns the registration a lost answer already created instead of
  adding a second one, and refuses the same id with other details
  (`idempotency_conflict`, `nextAction: refresh`). A create refused with
  `nextAction: refresh` reloads the registration list behind the form, and an
  `idempotency_conflict` also gives the open form a new id
  ([Admin SDK](admin.md#errors)).
- Generate, rotate, and print onsite event check-in QR codes.
- Update registration status, party size, and note.
- Mark checked-in or absent through backend routes, never by mutating tables.
- Export registrations as CSV with check-in timestamp, method, and actor. This
  uses `life_posts:update`, not generic `life_posts:read`, and remains an
  independent unpaginated endpoint. The Admin client downloads the returned
  content with the backend filename instead of treating raw CSV as page content.
- Publish, return to draft, archive, and audit life content.
- Treat Admin `LifePost.revision` as the required optimistic concurrency token.
  Every existing-post content/status/delete command sends it as
  `x-life-post-revision`; stale editors refresh after `life_post_state_changed`
  and never retry old content automatically.
- Publish may include `notifyApp` and optional notification title/body. The admin
  surface owns the user choice; notification delivery owns fanout, dedupe, retry,
  and provider evidence.
- Publish is one command. Unsaved editor content may be included in `content` so
  the backend validates and saves the content and `published` state atomically;
  Admin must not PATCH and then call publish as two commands.
- A publish-only reviewer does not send `content`; Admin presents the canonical
  draft as read-only and publishes only the revision returned by the backend.
- Public/member Life DTOs omit `revision`. Registration and check-in mutations
  are a separate aggregate and do not increment the life-post revision.

Notification translation (`translateLifePostNotification` in the same
helper):

- The request is available only while the Life post is still a pre-publication
  draft or review item.
- The Life feature owns the post status check and notification copy; the shared
  AI capability owns provider selection, Token limits, and audit usage records.
- Generated notification copy is an editor draft. The admin must still review
  it before including it in a publish request.

Publish request:

```json
{
  "visibility": "public",
  "content": {
    "title": "Friday fellowship",
    "body": "Dinner and prayer this Friday.",
    "ctaLabel": "Open details",
    "ctaUrl": "https://example.com/fellowship"
  },
  "notifyApp": true,
  "notification": {
    "title": "Friday fellowship",
    "body": "Dinner and prayer this Friday."
  }
}
```

Header for an existing post whose latest Admin response has `revision: 3`:

```text
x-life-post-revision: 3
```

## Documentation Linkage

If Admin Web life behavior changes, update:

- `docs/sdk/life_admin.md`
- `docs/api.md`
