import 'dart:async';

import 'package:mbc_walkwith/features/bible/data/bible_catalog_new_testament.dart';
import 'package:mbc_walkwith/features/bible/data/bible_catalog_old_testament.dart';
import 'package:mbc_walkwith/features/bible/data/bible_tts_engine.dart';
import 'package:mbc_walkwith/features/bible/data/study_repository.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_book.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_search_result.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_translation.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_verse.dart';
import 'package:mbc_walkwith/features/bible/domain/reading_progress_entry.dart';
import 'package:mbc_walkwith/features/bible/domain/study_annotation.dart';

import 'bible_translation_fixtures.dart';

class WidgetTestFakeStudyRepository implements StudyRepository {
  BibleBook _progressBook = _localizedBook(_romansBook, 'cuvs');
  int _progressChapter = 8;
  String? _progressVerseId;

  @override
  Future<List<BibleTranslation>> listBibleTranslations() async {
    return testBundledTranslations;
  }

  @override
  Future<List<BibleBook>> getBibleBooks(String translationId) async {
    return [...oldTestamentBibleBooks, ...newTestamentBibleBooks]
        .map((book) => _localizedBook(book, translationId))
        .toList(growable: false);
  }

  @override
  Future<BibleBook> getBibleBook(String bookId, String translationId) async {
    return _localizedBook(_findBook(bookId), translationId);
  }

  @override
  Future<List<BibleVerse>> getChapterVerses(
    String bookId,
    int chapter,
    String translationId,
  ) async {
    if (_isRomans(bookId) && chapter == 8) {
      return translationId == 'cuvt' ? _romans8Traditional : _romans8Simplified;
    }
    if (_isGenesis(bookId) && chapter == 1) {
      return _genesis1Simplified;
    }
    if (bookId == 'psa' && chapter == 119) {
      return _psalm119Simplified;
    }
    return const [];
  }

  @override
  Future<List<BibleSearchResult>> searchBibleVerses({
    required String query,
    required String translationId,
    int limit = 30,
  }) async {
    final cleanQuery = query.trim();
    if (cleanQuery.length < 2 || !cleanQuery.contains('万事')) {
      return const [];
    }
    return const [
      BibleSearchResult(
        verseId: 'rom.8.28',
        bookId: 'rom',
        bookName: '罗马书',
        chapter: 8,
        verse: 28,
        text: '我们晓得万事都互相效力，叫爱神的人得益处。',
        score: 1000,
        bookSortOrder: 45,
      ),
    ];
  }

  @override
  Future<ReadingProgressEntry> getReadingProgress({
    required String accountKey,
    required String translationId,
  }) async {
    return ReadingProgressEntry(
      book: _localizedBook(_progressBook, translationId),
      chapter: _progressChapter,
      verseId: _progressVerseId,
    );
  }

  @override
  Future<void> saveReadingProgress({
    required String accountKey,
    required String bookId,
    required int chapter,
    String? verseId,
  }) async {
    _progressBook = _findBook(bookId);
    _progressChapter = chapter;
    _progressVerseId = verseId;
  }

  @override
  Future<Map<String, StudyVerseAnnotation>> getChapterAnnotations({
    required String accountKey,
    required String bookId,
    required int chapter,
  }) async {
    return const {};
  }

  @override
  Future<void> saveVerseNote({
    required String accountKey,
    required String verseId,
    required String noteText,
  }) async {}

  @override
  Future<void> setVerseHighlight({
    required String accountKey,
    required String verseId,
    required String? highlightColor,
  }) async {}

  @override
  Future<void> setVerseBookmark({
    required String accountKey,
    required String verseId,
    required bool isBookmarked,
  }) async {}
}

BibleBook _findBook(String bookId) {
  if (_isRomans(bookId)) {
    return _romansBook;
  }
  if (_isGenesis(bookId)) {
    return _genesisBook;
  }
  for (final book in [...oldTestamentBibleBooks, ...newTestamentBibleBooks]) {
    if (book.id == bookId) {
      return book;
    }
  }
  return _romansBook;
}

BibleBook _localizedBook(BibleBook book, String translationId) {
  if (translationId != 'cuvt') {
    return book;
  }
  if (_isRomans(book.id)) {
    return const BibleBook(
      id: 'rom',
      testament: BibleTestament.newTestament,
      category: BibleBookCategory.paulineLetters,
      nameZh: '羅馬書',
      nameEn: 'Romans',
      abbreviationZh: '羅',
      abbreviationEn: 'Rom',
      chapterCount: 16,
      sortOrder: 45,
    );
  }
  return book;
}

bool _isRomans(String bookId) => bookId == 'rom';

bool _isGenesis(String bookId) => bookId == 'gen';

const _romansBook = BibleBook(
  id: 'rom',
  testament: BibleTestament.newTestament,
  category: BibleBookCategory.paulineLetters,
  nameZh: '罗马书',
  nameEn: 'Romans',
  abbreviationZh: '罗',
  abbreviationEn: 'Rom',
  chapterCount: 16,
  sortOrder: 45,
);

const _genesisBook = BibleBook(
  id: 'gen',
  testament: BibleTestament.old,
  category: BibleBookCategory.law,
  nameZh: '创世记',
  nameEn: 'Genesis',
  abbreviationZh: '创',
  abbreviationEn: 'Gen',
  chapterCount: 50,
  sortOrder: 1,
);

const _romans8Simplified = [
  BibleVerse(id: 'rom.8.1', number: 1, text: '如今，那些在基督耶稣里的就不定罪了。'),
  BibleVerse(id: 'rom.8.28', number: 28, text: '我们晓得万事都互相效力，叫爱神的人得益处。'),
];

const _romans8Traditional = [
  BibleVerse(id: 'rom.8.1', number: 1, text: '如今，那些在基督耶穌裏的就不定罪了。'),
  BibleVerse(id: 'rom.8.28', number: 28, text: '我們曉得萬事都互相效力，叫愛神的人得益處。'),
];

const _genesis1Simplified = [
  BibleVerse(id: 'gen.1.1', number: 1, text: '起初， 神创造天地。'),
  BibleVerse(id: 'gen.1.19', number: 19, text: '有晚上，有早晨，是第四日。'),
];

/// Long enough to scroll on a test screen.
final _psalm119Simplified = [
  for (var number = 1; number <= 40; number += 1)
    BibleVerse(
      id: 'psa.119.$number',
      number: number,
      text: '第$number节：你的话是我脚前的灯，是我路上的光。',
    ),
];

/// A system voice that reads each verse until [stop]: reading aloud stays on
/// its first verse while a test looks at it.
class WidgetTestTtsEngine implements TtsPlaybackEngine {
  final spoken = <String>[];
  Completer<Object?>? _speech;

  @override
  Future<Object?> speak(String text) {
    spoken.add(text);
    return (_speech = Completer<Object?>()).future;
  }

  @override
  Future<void> stop() async {
    _speech?.complete(0);
    _speech = null;
  }

  @override
  Future<void> prepareForBackgroundPlayback() async {}

  @override
  Future<void> awaitSpeakCompletion(bool enabled) async {}

  @override
  Future<void> pause() async {}

  @override
  Future<Object?> setLanguage(String languageCode) async => 1;

  @override
  Future<void> setPitch(double pitch) async {}

  @override
  Future<void> setSpeechRate(double rate) async {}

  @override
  Future<void> setVolume(double volume) async {}
}
