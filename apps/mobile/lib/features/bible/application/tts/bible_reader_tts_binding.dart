import '../../domain/bible_verse.dart';
import 'bible_reader_tts_session.dart';

/// What one reader shows of the App's reading aloud.
extension BibleReaderTtsBinding on BibleReaderTtsSession {
  /// The number of the verse the reader of [bookId] [chapter] shows being
  /// read aloud, if any.
  int? currentVerseNumber({
    required List<BibleVerse> verses,
    required String bookId,
    required int chapter,
  }) {
    if (!isActivePassage(bookId: bookId, chapter: chapter)) {
      return null;
    }
    final verseId = state.currentVerseId;
    if (verseId == null) {
      return null;
    }
    for (final verse in verses) {
      if (verse.id == verseId) {
        return verse.number;
      }
    }
    return null;
  }
}
