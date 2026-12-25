# Bible SDK

This document covers local Bible reading, search, TTS, reader assist, and backend Bible knowledge lookups.
Reading plans (assignments, day check-ins, the reader's plan banner and the
daily reminder) are in [Reading Plans SDK](reading_plans.md).

## Mobile Files

- Study repository: `apps/mobile/lib/features/bible/data/study_repository.dart`
  (its provider in `study_repository_providers.dart`)
- Bible text read providers (translations, books, a book, chapter verses, the
  reader cache window): `apps/mobile/lib/features/bible/application/bible_text_providers.dart`;
  verse search: `application/bible_search_provider.dart`; their request keys:
  `domain/bible_requests.dart`
- Bible people repository: `apps/mobile/lib/features/bible/data/bible_people_repository.dart`
- Bible places repository: `apps/mobile/lib/features/bible/data/bible_places_repository.dart`
- People, places and book introduction providers:
  `apps/mobile/lib/features/bible/application/bible_knowledge_providers.dart`
- Bible notes repository: `apps/mobile/lib/features/bible/data/bible_notes_repository.dart`
- Church note providers (note identity, a verse's notes):
  `apps/mobile/lib/features/bible/application/bible_note_providers.dart`
- Church note actions: `apps/mobile/lib/features/bible/application/bible_note_actions.dart`
- Progress, bookmark, highlight, and private note actions:
  `apps/mobile/lib/features/bible/application/study_annotation_actions.dart`,
  with the reading progress and chapter annotation providers in
  `study_annotation_providers.dart` beside it and `ReadingProgressEntry` in
  `domain/reading_progress_entry.dart`
- Reading aloud: the session in `apps/mobile/lib/features/bible/application/tts/`,
  its state types in `domain/bible_tts_state.dart`, the TTS controller and
  engine in `data/`
- Bible verse note DTOs: `apps/mobile/lib/features/bible/data/dto/bible_verse_note_dto.dart`
- External user identity: `apps/mobile/lib/core/identity/external_user_identity_repository.dart`
- Bible text packs: `apps/mobile/lib/core/content_packs/content_pack_manager.dart`
- App support directory for installed packs: `apps/mobile/lib/core/storage/application_directories.dart` (resolved in `main.dart`, passed in by override)
  (registry and read-only connections), with `content_pack_installer.dart`
  (install, checks, old-version cleanup) beside it
- Reader UI: `apps/mobile/lib/features/bible/presentation/bible_reader_page.dart`;
  reading aloud in the reader: the app bar's Read aloud action
  (`bible_reader_app_bar.dart`), the docked controls
  (`widgets/bible_reader_tts_dock.dart`, `widgets/bible_tts_bar.dart`,
  `widgets/bible_tts_speed_button.dart`) and the session calls they make
  (`bible_reader_tts_actions.dart`); the speed choices are in
  `domain/bible_tts_rate.dart`
- Search UI: `apps/mobile/lib/features/bible/presentation/bible_search_page.dart`
- Study book library: the Study tab
  (`apps/mobile/lib/features/study/presentation/study_tab.dart`) shows each
  category (`widgets/bible_book_section.dart`) as a grid of book cells
  (`widgets/bible_book_grid.dart`, `widgets/bible_book_cell.dart`) with one
  column count per testament, measured in `widgets/bible_book_grid_layout.dart`
  ([UI design system](../ui_design_system.md#5-study-ui)).
- Chapter picker: `widgets/chapter_grid_sheet.dart` (header, range chips) with
  `widgets/chapter_number_grid.dart` and `widgets/chapter_number_cell.dart`;
  the Study tab opens it with `showAppBottomSheet`, on the root navigator.
- Screens import `application/` and `domain/`, not `data/`. The exceptions,
  listed in `tools/scripts/mobile_presentation_data_reads.mjs`: the AI study sheet (a
  one-shot answer) and the reader page, which hands the reader settings
  repository to its scroll session so the last offset is saved after dispose.
- Reader settings storage: `apps/mobile/lib/features/bible/data/reader_settings_repository.dart`
  owns every reader preference key (study aids, speech rate, per-chapter
  scroll offset). These are device preferences, not per-account data.
- Reader settings state: `apps/mobile/lib/features/bible/application/reader_assist_settings_provider.dart`

## Assets

- Bible text assets: `apps/mobile/assets/bible/`
- Bible knowledge assets: `apps/mobile/assets/bible_knowledge/`

## Backend and Contracts

- Bible knowledge routes: `backend/src/modules/bible-knowledge/`
- Bible verse notes routes: `backend/src/modules/bible-verse-notes/`
- Admin Web page: `apps/admin_web/src/features/bible-knowledge/pages/BibleKnowledgePage.vue`
- Admin Bible notes page: `apps/admin_web/src/features/bible-notes/pages/BibleNotesPage.vue`
- Admin API helper: `apps/admin_web/src/core/api/bible_knowledge.ts`
- Admin Bible notes API helper: `apps/admin_web/src/core/api/bible_verse_notes.ts`

## SDK Rules

- Bible text reading should work offline from packaged assets.
- Bible people, places and a verse's church notes are paged lists the App shows
  whole: their repositories follow `nextCursor` through every page with
  `readEveryListPage` (`apps/mobile/lib/core/api/list_pages.dart`).
- The translation a screen reads comes from one place:
  `currentBibleTranslationProvider(appLocale)`
  (`apps/mobile/lib/features/bible/application/current_bible_translation_provider.dart`),
  which picks from the packs the manifest lists
  (`StudyRepository.listBibleTranslations`, `bibleTranslationsProvider`) by
  `BibleTranslation.forContentLocale` over `contentLocaleFor`. Of the full,
  non-reference packs (a reference-only pack or one of only part of the
  Bible, such as the Hebrew OT, is never read), it takes the first in the
  App's content locale (Chinese by the script `contentLocaleFor` resolves),
  else the first in that locale's language (a Traditional Chinese App reads
  `cuvs` when only it ships), else English. Its name, abbreviation,
  language and direction come from the pack descriptor: a Spanish App reads
  the Reina-Valera 1909 (`rvr1909`), with Spanish book names and voice.
  The Study tab, reader, search and settings pass
  `Localizations.localeOf(context)`; none of them maps locales to
  translations. There is no saved translation choice. A pack id the manifest
  does not have fails with `ContentPackException` instead of opening another
  translation.
- A pack keeps a verse its translation leaves out as a number with an empty
  text (`BibleVerse.hasText`): five in `web` (Luke 17:36, Acts 8:37, 15:34
  and 24:7, Romans 16:25), none in the others. The reader keeps the verse, so
  links, highlights and plan ranges still reach it, and says the translation
  has no text there; reading aloud, previous and next step over it.
- "Continue reading" opens at the verse its card names, the one read aloud
  last, else where the chapter was scrolled to.
- TTS reads local Bible text; it is not audio Bible playback.
- The reader shows reading aloud only while it is under way for the
  reader's passage (`BibleTtsState.isUnderway`: loading, speaking, paused,
  or stopped at an interruption or error the member resumes or
  dismisses). Otherwise there is no panel: the app bar's Read aloud
  action starts it from the first verse in view. While it is under way,
  a bar docked at the bottom of the reader, below the chapter and above
  the system inset, shows the verse or error with speed, previous verse,
  play or pause, next verse and stop; stopping or reading to the end of
  the chapter puts it away. It slides in and out, at once with reduced
  motion. The speed menu offers 0.75x, 1x, 1.25x and 1.5x of the default
  rate (`bibleTtsSpeedChoices`); the chosen rate is saved by the reader
  settings repository as before. The chapter's people and places are in
  the app bar's menu, so the bar holds at most four actions.
- The TTS voice follows the language of the pack being read
  (`BibleTranslation.localeCode`, mapped to a system voice by
  `BibleTtsEngineSetup.speechLanguageFor`), never the App's language.
- TTS records each verse of personal reading it starts as reading progress
  for the account using the App when the verse starts (`settledAccountKey`,
  passed through the recorder to `StudyAnnotationActions.saveReadingProgress`
  as `forAccount`). While a
  sign-in or sign-out still loads the next account, or the session restore
  fails, the verse is not recorded. A write that fails is reported once by
  the action and reading goes on.
- Whether reading counts as the member's own progress is one input, the
  `BibleReadingSource` the reader route was opened with: `readingPlan` when
  `ReadingPlanReaderRoute` (`reading_plans/presentation/`, sole writer and
  reader of `source=plan`, the plan title and the day as `extra`)
  finds a plan day, else `personal`. It goes to every TTS `play`/`moveBy`,
  and a reader binds to reading aloud (state, verse highlight, auto-scroll,
  a `play` that continues, `moveBy`) only for the same chapter, translation
  and source (`isActivePassage`, `BibleReaderTtsBinding`). An opening reader
  stops reading aloud unless it shows that passage, so opening a plan day stops
  personal reading aloud of its chapter. A plan reader shown again after a
  personal reader of its chapter closes does not take that reading over:
  it goes on in the background as the member's own, and the plan reader's
  play starts the plan day from its visible verse, which stops it. Both
  the page (opening a chapter) and TTS (each verse) record through
  `BibleReadingProgressRecorder` (`bible/application/`), which records only
  personal reading. Reading a plan day, on screen or aloud, never moves
  "continue reading"; the plan keeps its own progress through day
  check-ins (see [Reading Plans SDK](reading_plans.md)). The scroll position is likewise saved only for personal
  reading: the reader's `BibleReaderScrollSession` takes the same source
  (and follows it when the route changes), so a plan day saves no offset
  after a scroll, on another chapter, or when the reader closes by the app
  bar or the system back.
- Reading aloud belongs to the account that started it, as sermon playback
  does: when another account settles, `bibleReaderTtsSessionProvider` stops
  it, so the old session records no verses for the new account.
- Reader assist should fall back to bundled knowledge only when the backend
  request fails with an API/transport error. A successful but malformed
  knowledge envelope or item is a contract failure and must remain visible.
- Search and chapter navigation should not require network access for packaged translations.
- Search folds Latin diacritics and case the way the packs' FTS5
  `unicode61` index does (`normalizeSearchText`,
  `bible/data/local/bible_search_ranker.dart`, with
  `latin_diacritic_folding.dart`): "senor" finds "Señor", "fue" finds "fué".
  The query and the verse text are folded alike for ranking, and letters of
  every script are kept. A query word splits where the index splits it
  (`searchWords`): "God's" is looked up as the phrase `god s`, so it finds
  "God’s" with either apostrophe, and the `LIKE` search of a pack without an
  index accepts either too.
- People and places come only for translations their data covers
  (`BibleKnowledgeLanguage.forTranslation`: `web`, `cuvs`, `cuvt`). For any
  other, such as `rvr1909`, the repositories return none without a request,
  and the reader highlights none and reports nothing.
- Backend knowledge APIs can enrich people/place data but should not block reading.
- Public verse notes are backend-owned and linked by stable `verseId`; do not copy Bible text into note payloads.
- App note requests should send member `Authorization` when available and always include the core `X-External-User-Id` for low-sensitivity guest ownership.
- Public verse notes can be authored by signed-in members or by a device-owned
  external user id.
- The verse-note query projection depends on both the current member session
  and installation external id. A sign-in, sign-out, or account switch must
  reload note ownership instead of retaining another identity's `isMine` state.
  `bibleNotesIdentityProvider` builds that identity from
  `currentIdentityProvider` once; the verse list and
  the note actions pass it to the repository explicitly, so opening a verse
  loads its notes once and the repository holds no `Ref`.
- Public verse note response envelopes and DTO fields are parsed strictly.
  Missing or mistyped fields, unknown author types, invalid dates, malformed
  lists, and references that do not match `verseId` must fail instead of being
  replaced with empty notes or fallback values. `authorType` is the
  `BibleVerseNoteAuthorType` enum; ownership display still comes from `isMine`.
- Authors may edit only notes that are still `published`; editing must not
  restore a note hidden by admin moderation.
- `BibleNoteActions.save` refuses a note longer than the contract's 2000, or
  a guest name longer than 80 (trimmed, UTF-16), before sending
  (`bible_verse_note_limits.dart`, [Errors](errors.md#app-form-text-limits)).
- `BibleNoteActions.save` sends the editor's `SubmissionId` as
  `clientRequestId` with a new note; an update sends none. Both send the
  guest name when one is typed. On a submission conflict, or when the note is
  no longer there (`404`), it reads the verse's notes again, moves the id on
  and throws `VerseNoteOutOfDate` with the reader's published note, or null.
  The editor keeps the typed text; its next send updates that note, or
  publishes a new one. While the notes cannot be read, the id stays
  ([Errors](error_codes.md#form-submission-ids)).
- Hidden notes can only be restored through admin moderation routes.
- Private local notes, highlights, and bookmarks remain in `StudyNotes`/`StudyBookmarks` unless a future sync feature explicitly changes the source of truth.

## Documentation Linkage

If Bible SDK behavior changes, update:

- `docs/sdk/bible.md`
- `docs/sdk/reading_plans.md` when reading plan screens or the reader's plan
  banner depend on the change
- `docs/api.md` for backend Bible knowledge and verse note endpoints
- `docs/development_guidelines.md` when asset or directory rules change
