import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../data/study_repository.dart';

final studyAnnotationActionsProvider = Provider<StudyAnnotationActions>(
  (ref) => StudyAnnotationActions(ref),
);

/// Local reading progress, bookmarks, highlights and private verse notes.
/// Every write refreshes the cached views, even after the reader has closed.
class StudyAnnotationActions {
  const StudyAnnotationActions(this._ref);

  final Ref _ref;

  StudyRepository get _repository => _ref.read(studyRepositoryProvider);

  Future<void> saveReadingProgress({
    required String bookId,
    required int chapter,
  }) async {
    await _repository.saveReadingProgress(bookId: bookId, chapter: chapter);
    _ref.invalidate(readingProgressProvider);
  }

  Future<void> setVerseBookmark({
    required String verseId,
    required bool isBookmarked,
  }) async {
    await _repository.setVerseBookmark(
      verseId: verseId,
      isBookmarked: isBookmarked,
    );
    _ref.invalidate(studyAnnotationsProvider);
  }

  Future<void> setVerseHighlight({
    required String verseId,
    required String? highlightColor,
  }) async {
    await _repository.setVerseHighlight(
      verseId: verseId,
      highlightColor: highlightColor,
    );
    _ref.invalidate(studyAnnotationsProvider);
  }

  Future<void> saveVerseNote({
    required String verseId,
    required String noteText,
  }) async {
    await _repository.saveVerseNote(verseId: verseId, noteText: noteText);
    _ref.invalidate(studyAnnotationsProvider);
  }
}
