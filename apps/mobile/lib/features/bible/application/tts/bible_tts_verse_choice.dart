import '../../domain/bible_tts_state.dart';
import '../../domain/bible_verse.dart';

/// The verse a play of [verses] starts at: another passage from its first
/// verse in view, the same one from where [state] left it.
int bibleTtsStartIndex({
  required List<BibleVerse> verses,
  required BibleTtsState state,
  required bool samePassage,
  required int? firstVisibleVerseIndex,
}) {
  final index = !samePassage
      ? firstVisibleVerseIndex
      : switch (state.status) {
          BibleTtsStatus.idle || BibleTtsStatus.stopped =>
            firstVisibleVerseIndex ?? state.currentVerseIndex,
          BibleTtsStatus.error || BibleTtsStatus.interrupted =>
            state.currentVerseIndex ?? firstVisibleVerseIndex,
          BibleTtsStatus.loading ||
          BibleTtsStatus.paused ||
          BibleTtsStatus.speaking => state.currentVerseIndex,
        };
  return (index ?? 0).clamp(0, verses.length - 1);
}

/// The first verse with text at [from] or beyond it in the direction of
/// [step]; null when there is none.
int? bibleTtsIndexWithText(
  List<BibleVerse> verses,
  int from, {
  required int step,
}) {
  for (var i = from; i >= 0 && i < verses.length; i += step) {
    if (verses[i].hasText) {
      return i;
    }
  }
  return null;
}
