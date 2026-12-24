import 'bible_book.dart';

class ReadingProgressEntry {
  const ReadingProgressEntry({
    required this.book,
    required this.chapter,
    this.verseId,
  });

  final BibleBook book;
  final int chapter;
  final String? verseId;

  /// The number of the verse read aloud last; null when only the chapter is
  /// known.
  int? get verseNumber => int.tryParse(verseId?.split('.').last ?? '');
}
