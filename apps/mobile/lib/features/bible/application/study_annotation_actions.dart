import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/diagnostics/app_error_reporter.dart';
import '../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../core/identity/local_account_key.dart';
import '../data/study_repository.dart';
import 'study_annotation_providers.dart';

final studyAnnotationActionsProvider = Provider<StudyAnnotationActions>(
  (ref) => StudyAnnotationActions(ref),
);

/// Local reading progress, bookmarks, highlights and private verse notes for
/// whoever is using the App. Every write refreshes the cached views, even
/// after the reader has closed.
///
/// These writes never leave the device, so no failure is expected: each one
/// is reported here and rethrown for the caller to show or skip. A write
/// that waited on a failed session restore is not reported again: the
/// session owner reported that failure, or skipped it as the network's.
class StudyAnnotationActions {
  const StudyAnnotationActions(this._ref);

  final Ref _ref;

  StudyRepository get _repository => _ref.read(studyRepositoryProvider);

  Future<String> _accountKey() => _ref.read(localAccountKeyProvider.future);

  /// Saves for the current account, or for [forAccount] when the caller
  /// already knows whose reading it is: Bible TTS passes the account that
  /// was using the App when the verse started.
  Future<void> saveReadingProgress({
    required String bookId,
    required int chapter,
    String? verseId,
    String? forAccount,
  }) {
    return _reportFailure('saving reading progress', () async {
      await _repository.saveReadingProgress(
        accountKey: forAccount ?? await _accountKey(),
        bookId: bookId,
        chapter: chapter,
        verseId: verseId,
      );
      _ref.invalidate(readingProgressProvider);
    });
  }

  Future<void> setVerseBookmark({
    required String verseId,
    required bool isBookmarked,
  }) {
    return _reportFailure('saving a verse bookmark', () async {
      await _repository.setVerseBookmark(
        accountKey: await _accountKey(),
        verseId: verseId,
        isBookmarked: isBookmarked,
      );
      _ref.invalidate(studyAnnotationsProvider);
    });
  }

  Future<void> setVerseHighlight({
    required String verseId,
    required String? highlightColor,
  }) {
    return _reportFailure('saving a verse highlight', () async {
      await _repository.setVerseHighlight(
        accountKey: await _accountKey(),
        verseId: verseId,
        highlightColor: highlightColor,
      );
      _ref.invalidate(studyAnnotationsProvider);
    });
  }

  Future<void> saveVerseNote({
    required String verseId,
    required String noteText,
  }) {
    return _reportFailure('saving a private verse note', () async {
      await _repository.saveVerseNote(
        accountKey: await _accountKey(),
        verseId: verseId,
        noteText: noteText,
      );
      _ref.invalidate(studyAnnotationsProvider);
    });
  }

  Future<void> _reportFailure(
    String context,
    Future<void> Function() write,
  ) async {
    final errorReporter = _ref.read(appErrorReporterProvider);
    try {
      await write();
    } catch (error, stack) {
      errorReporter.reportUnlessExpected(error, stack, context: context);
      rethrow;
    }
  }
}
