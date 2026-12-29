# MBC WalkWith Database Plan

Status: draft

This document covers the backend's Postgres persistence. What the App keeps on
the device is described in the App repository.

## 1. Database Decisions

### Display priority contract

Admin-authored records fetched for ordered frontend display use one column
named `sort`. It is a non-negative integer, defaults to `0`, and is ordered
descending so larger values have higher priority. Every repository adds a
domain-specific secondary order and a stable ID tie-breaker.

This contract does not apply to canonical sequence fields such as Bible book
`sort_order`, or to operational/history records such as transactions,
registrations, assignments, progress, read state, and audit logs.

Canonical sequence fields use `position`, start at `0`, and are ordered
ascending. Repositories add a stable ID tie-breaker. Current owners include
course lessons; these records
must never reuse display-priority `sort`.

Backend source of truth:

```text
Postgres
```

Supporting storage:

```text
Object storage:
  MP3, images, generated PDF statements

Postgres notification tasks:
  push delivery state, retry evidence, and lightweight scheduler checkpoints

pgvector:
  backend vector search for sermons, commentary, and study resources
```

## 2. Backend Tables

Backend tables, by owning domain:

```text
users
member_profiles
member_sessions
member_login_codes
member_external_identities
admin_users
admin_refresh_tokens
admin_access_token_revocations
app_settings
worship_schedule
worship_services
church_directory_households
church_directory_people
church_directory_photos
church_directory_imports
audit_logs
bible_knowledge_entities
bible_verse_notes
content_translation_chunks
sermons
sermon_transcripts
sermon_translations
sermon_outlines
sermon_references
sermon_topics
sermon_playback_progress
sermon_audio_cleanup_tasks
sermon_discussion_guides
sermon_discussion_responses
public_posts
life_post_translations
life_post_reads
event_registrations
event_check_in_codes
media_assets
media_object_cleanup_tasks
prayer_requests
care_requests
care_follow_ups
newcomer_profiles
newcomer_follow_ups
giving_funds
giving_transactions
annual_statements
payment_provider_events
ministry_groups
group_applications
group_memberships
group_material_assignments
group_attendance_records
courses
course_lessons
course_enrollments
serving_teams
serving_roles
serving_assignments
serving_availability_records
serving_check_ins
member_device_tokens
notification_messages
member_notification_items
notification_delivery_tasks
```

Rate limiting:

```text
rate_limit_buckets
```

`rate_limit_buckets` holds the fixed-window counters for every backend rate
limiter (admin auth, member auth, anonymous App writes, AI). It is shared by all
API processes, so a limit holds across restarts, multiple processes, and
multiple hosts. `key_hash` is a SHA-256 of the namespaced limiter key; emails,
IPs, and installation ids are never stored. One atomic upsert starts an expired
window or increments the active one, capping `count` at `limit + 1`. Expired
rows are deleted by the API at most once per minute per process. The table is
operational state, not business history: losing it only resets current windows.

Reading plans:

```text
reading_plans
reading_plan_days
reading_plan_assignments
reading_plan_day_progress
```

`reading_plan_assignments` is one execution attempt, not one permanent row per
user and plan. It stores `attempt_number`, immutable plan title/duration
snapshots, and backend-owned `ended_at`. A partial unique index permits only one
open (`not_started`, `active`, or `paused`) assignment per user and plan while
retaining completed and abandoned history.

`public_posts.revision` is the canonical optimistic concurrency token for the
life-content aggregate. It starts at `0` and increments only for content or
publication-state writes. Event registrations, attendance, check-in codes, and
member read states remain separate aggregates and do not advance it.
`public_posts.image_media_id` references `media_assets`; public image URLs are
derived projections and are never stored on the Life aggregate.

`media_object_cleanup_tasks` records object-storage cleanup candidates created
before a new media object is stored and bound to `media_assets`. The production repository
inserts the media row and removes its candidate in one Postgres transaction.
Failed object deletion remains retryable without exposing `storage_key` through
API or audit projections.

Both cleanup task tables (`media_object_cleanup_tasks`,
`sermon_audio_cleanup_tasks`) have `next_attempt_at`, when the retry scheduler
attempts the task next, and `claimed_until`, set while an attempt runs. An
attempt claims its task with a row lock (`FOR UPDATE SKIP LOCKED`) before it
deletes the object, and only a `pending` task that was never claimed can be
removed to bind its object. Both columns are backend-only.

Consent-driven bucket relocation transforms the target object's
`unbound_upload` candidate into a `relocated_source` candidate in the same
transaction that switches `media_assets.storage_key`. Therefore a crash before
the transaction leaves the old canonical object intact, while a crash after it
leaves the old object recoverable through the cleanup task.

Current `member_profiles` profile extension fields:

```text
address
faith_start_year
baptized_year
joined_church_at
emergency_contact_name
emergency_contact_phone
```

These fields are canonical on the backend. The mobile app may cache the latest
profile envelope with the member session, but it must refresh from
`GET /v1/member/auth/me` and write through `PATCH /v1/member/profile`.
Member password hashes are backend-only columns on `users` and are accessed
only by member auth services. `users.verified_email` is the email the member
proved to be theirs, by a code sent there or by Google or Apple; it is null, or
differs from `email`, while nobody proved the current one. Expired
`member_sessions` and `member_login_codes` are deleted every hour.

Rules:

- Use UUIDs for business entities.
- Use stable text IDs for Bible books and verses, for example `rom` and `rom.8.28`.
- Store public verse reflections in `bible_verse_notes` by `verse_id`; do not copy Bible text into the note row.
- Use integer cents for money.
- Store timestamps in UTC.
- Store provider IDs separately from internal IDs.
- Keep finance access separate from content admin access.

`sermons.revision` is the canonical optimistic-concurrency token for the full
sermon aggregate. It is a non-negative integer initialized to `0` and incremented
inside the same transaction for every metadata, status, transcript/outline/
reference, or audio mutation. Admin write commands compare their submitted
revision while the parent sermon row is locked. Public App projections omit the
field; timestamps and serialized child content are not concurrency tokens.

`sermon_audio_cleanup_tasks` is the recovery source of truth for audio objects
that became unbound through upload revision conflicts, replacement, explicit
audio removal, or sermon deletion. It stores an internal unique storage path,
reason, `pending / failed / succeeded` status, attempts, safe error summary, and
timestamps. `sermon_id` remains a UUID but intentionally has no foreign key so
cleanup evidence survives deletion of the sermon aggregate. The storage path
is backend-only and is omitted from API and audit projections.

`sermon_discussion_guides` holds one row per sermon: a save locks the sermon and
replaces the row it finds; the index on `sermon_id` is unique.

Its `questions`, `action_steps` and `prayer_prompts` JSONB values are parsed
through the complete shared schema when read. Malformed persisted structures
are data-integrity failures; repositories must not filter invalid entries or
substitute empty arrays.

Bible text rule:

- The backend stores no Bible text; the texts, their sources and the tools
  that pack them are in the App repository.
- Verse ids are the same in every translation: `bookId = rom`,
  `chapterId = rom.8`, `verseId = rom.8.28`.

## 3. Migrations

- The domain files under `backend/src/shared/db/schema/` are the backend
  schema source of truth, one per owning module.
- Every schema change must have a Drizzle Kit migration file under
  `backend/migrations/`.
- Migrations must be committed with the feature code.
- Normal schema migrations should be generated with `bun run db:generate` from
  `backend/`.
- Complex backfills or data repair may use hand-written SQL, but the migration
  must still be registered in `backend/migrations/meta/_journal.json`.
- `bun run db:check` must pass before migration work is finished.
- `bun run db:migrate` is the only supported backend migration execution path.
- Production migrations should be reversible where practical.

## 4. Indexes

Important local indexes:

```text
local_sermon_references(verse_id)
local_sermon_outlines(sermon_id, sort)
local_sermon_topics(topic)
local_life_posts(sort, starts_at)
local_life_posts(type, starts_at)
local_sermon_progress(account_key, updated_at)
study_notes / study_bookmarks primary key (account_key, verse_id)
```

Important backend indexes:

```text
sermons(sermon_date)
sermons(speaker)
sermons(series)
sermon_references(verse_id)
sermon_topics(topic)
public_posts(sort)
public_posts(starts_at)
public_posts(status)
public_posts(visibility)
life_post_reads(user_id)
life_post_reads(read_at)
prayer_requests(author_user_id, created_at, id)
prayer_requests(status, created_at, id)
prayer_requests(created_at, id)
prayer_requests(visibility)
prayer_requests(group_id)
giving_transactions(user_id, given_at, id)
giving_transactions(given_at, id)
annual_statements(user_id, updated_at, id)
annual_statements(tax_year, updated_at, id)
payment_provider_events(received_at, id)
media_assets(kind, created_at, id)
media_object_cleanup_tasks(status, updated_at, id)
sermon_audio_cleanup_tasks(status, updated_at, id)
sermon_discussion_responses(guide_id, updated_at, id)
bible_verse_notes(verse_id, status, created_at, id)
bible_verse_notes(created_at, id)
reading_plan_assignments(updated_at, id)
reading_plan_assignments(plan_id, updated_at, id)
giving_funds(status)
event_registrations(life_post_id, user_id) where status is confirmed or checked_in
users(updated_at, id)
newcomer_profiles(updated_at, id)
group_memberships(group_id, user_id)
group_applications(group_id, updated_at, id)
group_attendance_records(group_id, meeting_date, id)
course_enrollments(course_id, updated_at, id)
course_enrollments(course_id, user_id) where status is submitted, enrolled or waitlisted
serving_assignments(starts_at, id)
serving_assignments(user_id, starts_at, id)
serving_availability_records(starts_at, id)
serving_availability_records(user_id, starts_at, id)
serving_check_ins(updated_at, id)
serving_check_ins(user_id, updated_at, id)
care_requests(updated_at, id)
care_requests(user_id, updated_at, id)
care_requests(status)
care_requests(assignee_admin_user_id)
care_follow_ups(care_request_id)
member_device_tokens(user_id)
member_device_tokens(push_token)
member_device_tokens(installation_id) where user_id is null
notification_messages(dedupe_key)
notification_messages(audience)
member_notification_items(user_id, created_at)
member_notification_items(user_id, read_at)
member_notification_items(user_id, archived_at)
notification_delivery_tasks(dedupe_key)
notification_delivery_tasks(status, next_attempt_at)
notification_delivery_tasks(audience)
audit_logs(actor_user_id)
audit_logs(created_at)
rate_limit_buckets(reset_at)
```

`audit_logs.created_at` is `timestamptz(3)` with default `clock_timestamp()`:
whole milliseconds, the time the API serialises and the audit list cursor
carries, stamped when each row is written rather than at its transaction's
start.

`notification_delivery_tasks.created_at` is `timestamptz(3)` too, with default
`now()`, for the same reason: its admin list pages by a `<time>~<id>` cursor in whole milliseconds. Rows of one
transaction share the time and are ordered by id. Any column a keyset list
sorts by holds whole milliseconds (`docs/api_standards.md` §11): either
`timestamptz(3)` or a value the backend always writes from a JavaScript date
(`sermons.sermon_date`, `reading_plan_assignments.ended_at`).

The sort columns of the giving, media, cleanup-task, discussion, verse-note and
reading-plan lists are `timestamptz(3)` for the same reason:
`giving_transactions.given_at`, `payment_provider_events.received_at`,
`created_at` of `media_assets` and `bible_verse_notes`, and `updated_at` of
`annual_statements`, `media_object_cleanup_tasks`,
`sermon_audio_cleanup_tasks`, `sermon_discussion_guides`,
`sermon_discussion_responses`, `reading_plans` and
`reading_plan_assignments`.

The people lists sort by `timestamptz(3)` columns: `prayer_requests.created_at`;
`updated_at` of `users`, `newcomer_profiles`, `care_requests`,
`ministry_groups`, `group_memberships`, `group_applications`,
`group_material_assignments`, `courses`, `course_enrollments`,
and `serving_check_ins`;
`group_attendance_records.meeting_date`; and `starts_at` of
`serving_assignments` and `serving_availability_records`. The ones that grow
have an index on that time and `id`, after the column every read filters by.
It is a plain ascending index: Postgres reads it backwards for a newest-first
list, while one declared `DESC NULLS LAST` (Drizzle's `.desc()`) does not
match `ORDER BY ... DESC`.

## 5. Stage Two Schema Rules

- Analytics are computed from the canonical tables; no snapshot table is part
  of the schema. Sermon discovery queries canonical sermon tables directly; no
  sermon search index or index lifecycle is part of the schema.
- QR check-in payloads are not durable attendance state; durable state lives in `event_registrations`.
- Group membership, course enrollment, serving assignments, care requests, notification delivery changes, giving fund settings, and data exports require audit events.
- Sensitive tables such as `care_requests`, `care_follow_ups`, financial tables, member roles, and data exports must not be mirrored into ordinary mobile cache.
- Normal member administration is status-based (`inactive` / `blocked`), not a
  physical delete. Member identity and profile writes are transactional so
  related financial, audit, notification, study, and ministry history remains
  addressable.
- Fund allocation is stored with the giving transaction created at checkout time, then updated by Stripe webhook status changes.
- `giving_transactions` enforces non-null `(provider, provider_transaction_id)`, `(provider, provider_checkout_session_id)`, and `(provider, provider_charge_id)` uniqueness so one Stripe identity cannot mutate or reconcile multiple gifts.
- `provider_charge_id` is backend-only payout reconciliation identity. It links Stripe payout balance-transaction charge sources to canonical gifts without exposing a second client-side transaction truth.
- Notification delivery tasks must store dedupe keys, retry state, provider evidence, audience, preference key, and explicit recipient IDs when applicable. Delivery tasks also keep backend-only pending device IDs plus a lease ID/expiry so concurrent senders cannot duplicate delivery and partial retries do not resend successful devices.
- Guest push device rows may have no `user_id`; they are eligible only for public notification delivery and must never create member inbox rows. A password reset and a cleared unproved account set a member's rows to null `user_id`; an installation keeps one guest row, the last seen active one.
