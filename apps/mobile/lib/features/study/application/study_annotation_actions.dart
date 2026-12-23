import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/local_account_key.dart';
import '../data/study_repository.dart';

final studyAnnotationActionsProvider = Provider<StudyAnnotationActions>(
  (ref) => StudyAnnotationActions(ref),
);

/// Local reading progress, bookmarks, highlights and private verse notes for
/// whoever is using the App. Every write refreshes the cached views, even
/// after the reader has closed.
class StudyAnnotationActions {
  const StudyAnnotationActions(this._ref);

  final Ref _ref;

  StudyRepository get _repository => _ref.read(studyRepositoryProvider);

  Future<String> _accountKey() => _ref.read(localAccountKeyProvider.future);

  Future<void> saveReadingProgress({
    required String bookId,
    required int chapter,
    String? verseId,
  }) async {
    await _repository.saveReadingProgress(
      accountKey: await _accountKey(),
      bookId: bookId,
      chapter: chapter,
      verseId: verseId,
    );
    _ref.invalidate(readingProgressProvider);
  }

  Future<void> setVerseBookmark({
    required String verseId,
    required bool isBookmarked,
  }) async {
    await _repository.setVerseBookmark(
      accountKey: await _accountKey(),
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
      accountKey: await _accountKey(),
      verseId: verseId,
      highlightColor: highlightColor,
    );
    _ref.invalidate(studyAnnotationsProvider);
  }

  Future<void> saveVerseNote({
    required String verseId,
    required String noteText,
  }) async {
    await _repository.saveVerseNote(
      accountKey: await _accountKey(),
      verseId: verseId,
      noteText: noteText,
    );
    _ref.invalidate(studyAnnotationsProvider);
  }
}
