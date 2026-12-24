import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../domain/bible_reading_source.dart';
import 'study_annotation_actions.dart';

final bibleReadingProgressRecorderProvider =
    Provider<BibleReadingProgressRecorder>(
      (ref) => BibleReadingProgressRecorder(
        ref.read(studyAnnotationActionsProvider),
      ),
    );

/// Records reading as the member's own progress, for the reader opening a
/// chapter and for Bible TTS starting a verse. Both pass the
/// [BibleReadingSource] the reader was opened with, and only personal
/// reading is recorded: reading a plan day, on screen or aloud, leaves
/// "continue reading" where it was.
class BibleReadingProgressRecorder {
  const BibleReadingProgressRecorder(this._actions);

  final StudyAnnotationActions _actions;

  /// [forAccount] names the account when the caller already settled it, as
  /// Bible TTS does for the account using the App when the verse starts.
  Future<void> record({
    required BibleReadingSource source,
    required String bookId,
    required int chapter,
    String? verseId,
    String? forAccount,
  }) async {
    if (!source.countsAsPersonalProgress) {
      return;
    }
    try {
      await _actions.saveReadingProgress(
        bookId: bookId,
        chapter: chapter,
        verseId: verseId,
        forAccount: forAccount,
      );
    } catch (_) {
      // The action already reported it. Progress is auxiliary: it must not
      // keep the member from the Bible text or stop reading aloud.
    }
  }
}
