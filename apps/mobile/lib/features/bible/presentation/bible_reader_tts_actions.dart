import 'dart:async';

import '../application/tts/bible_reader_tts_binding.dart';
import '../application/tts/bible_reader_tts_session.dart';
import '../domain/bible_reading_source.dart';
import '../domain/bible_translation.dart';
import '../domain/bible_tts_state.dart';
import '../domain/bible_verse.dart';

/// What the reader's Read aloud action and its docked controls do with the
/// passage the reader shows. [BibleReaderTtsSession] owns reading aloud; a
/// reader binds to it only for its own passage ([BibleReaderTtsBinding]).
class BibleReaderTtsActions {
  const BibleReaderTtsActions({
    required this.session,
    required this.translation,
    required this.bookId,
    required this.bookName,
    required this.chapter,
    required this.source,
    required this.verses,
    required this.firstVisibleVerseIndex,
  });

  final BibleReaderTtsSession session;
  final BibleTranslation translation;
  final String bookId;
  final String bookName;
  final int chapter;
  final BibleReadingSource source;
  final List<BibleVerse> verses;

  /// The first verse in view, where a new reading aloud starts.
  final int? Function() firstVisibleVerseIndex;

  /// Reading aloud as this reader shows it: nothing read before the reader's
  /// passage is the one read aloud.
  BibleTtsState get state => session.stateFor(
    translationId: translation.id,
    bookId: bookId,
    chapter: chapter,
    source: source,
  );

  int? get currentVerseNumber => session.currentVerseNumber(
    verses: verses,
    translationId: translation.id,
    bookId: bookId,
    chapter: chapter,
    source: source,
  );

  void play() {
    unawaited(
      session.play(
        verses: verses,
        translation: translation,
        bookId: bookId,
        bookName: bookName,
        chapter: chapter,
        source: source,
        firstVisibleVerseIndex: firstVisibleVerseIndex(),
      ),
    );
  }

  void pause() => unawaited(session.pause());

  void stop() => unawaited(session.stop());

  void previous() => _moveBy(-1);

  void next() => _moveBy(1);

  void setRate(double rate) => unawaited(session.updateRate(rate));

  void _moveBy(int delta) {
    unawaited(
      session.moveBy(
        delta: delta,
        verses: verses,
        translation: translation,
        bookId: bookId,
        bookName: bookName,
        chapter: chapter,
        source: source,
      ),
    );
  }
}
