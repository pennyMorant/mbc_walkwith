import '../../data/bible_tts_controller.dart';
import '../../domain/bible_reading_source.dart';
import '../../domain/bible_verse.dart';
import 'bible_reader_tts_session.dart';

/// What one reader shows of the App's reading aloud. A reader binds to it
/// only while it reads the reader's chapter in the reader's translation for
/// the reader's reading source ([BibleReaderTtsSession.isActivePassage]): a
/// plan day of the chapter the member reads aloud for themselves, or the
/// chapter in another translation, shows nothing read there, and its play
/// starts its own reading aloud.
extension BibleReaderTtsBinding on BibleReaderTtsSession {
  /// The state the reader of [bookId] [chapter] of [translationId] opened
  /// for [source] shows: the session's own when it reads that passage,
  /// otherwise nothing read there yet, at the member's rate.
  BibleTtsState stateFor({
    required String translationId,
    required String bookId,
    required int chapter,
    required BibleReadingSource source,
  }) {
    return isActivePassage(
          translationId: translationId,
          bookId: bookId,
          chapter: chapter,
          source: source,
        )
        ? state
        : BibleTtsState.initial(rate: state.rate);
  }

  /// The number of the verse the reader of [bookId] [chapter] of
  /// [translationId] opened for [source] shows being read aloud, if any.
  int? currentVerseNumber({
    required List<BibleVerse> verses,
    required String translationId,
    required String bookId,
    required int chapter,
    required BibleReadingSource source,
  }) {
    if (!isActivePassage(
      translationId: translationId,
      bookId: bookId,
      chapter: chapter,
      source: source,
    )) {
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
