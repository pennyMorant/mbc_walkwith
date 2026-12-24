// The only App screens that reach their feature's data layer: one-shot
// requests whose result only the open sheet shows, and device preferences
// handed to a widget-owned session. Every other screen reads through the
// providers and actions in application/. Paths are relative to
// apps/mobile/lib.
//
// check_sdk_boundaries.mjs allows each `provider` read in `file`;
// check_mobile_import_graph.mjs allows `file` to import `data`, and warns
// when an entry is no longer used.
export const presentationDataReads = [
  {
    file: "features/sermons/presentation/widgets/sermon_ai_question_sheet.dart",
    data: "features/sermons/data/sermon_ai_repository.dart",
    provider: "sermonAiRepositoryProvider",
    reason: "one-shot AI answer shown in the sheet"
  },
  {
    file: "features/bible/presentation/widgets/ai_study_sheet.dart",
    data: "features/bible/data/ai_study_repository.dart",
    provider: "aiStudyRepositoryProvider",
    reason: "one-shot AI answer shown in the sheet"
  },
  {
    file: "features/bible/presentation/bible_reader_page.dart",
    data: "features/bible/data/reader_settings_repository.dart",
    provider: "readerSettingsRepositoryProvider",
    reason: "scroll offsets saved by the page's scroll session after dispose"
  }
];
