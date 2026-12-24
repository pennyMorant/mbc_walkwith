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
}
