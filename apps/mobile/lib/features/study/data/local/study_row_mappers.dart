import '../../domain/bible_book.dart';
import '../../domain/bible_verse.dart';

BibleBook bookFromPackRow(Map<String, Object?> row) {
  final nameLocal = (row['name_local'] as String? ?? '').trim();
  final nameEn = (row['name_en'] as String? ?? '').trim();
  final abbrLocal = (row['abbr_local'] as String? ?? '').trim();
  final abbrEn = (row['abbr_en'] as String? ?? '').trim();

  return BibleBook(
    id: row['id'] as String? ?? '',
    testament: testamentFromStorage(row['testament'] as String? ?? 'old'),
    category: categoryFromStorage(row['category'] as String? ?? 'law'),
    nameZh: nameLocal.isNotEmpty ? nameLocal : nameEn,
    nameEn: nameEn.isNotEmpty ? nameEn : nameLocal,
    abbreviationZh: abbrLocal.isNotEmpty ? abbrLocal : abbrEn,
    abbreviationEn: abbrEn.isNotEmpty ? abbrEn : abbrLocal,
    chapterCount: (row['chapter_count'] as num?)?.toInt() ?? 1,
    sortOrder: (row['sort_order'] as num?)?.toInt() ?? 0,
  );
}

BibleVerse verseFromPackRow(Map<String, Object?> row) {
  return BibleVerse(
    id: row['id'] as String? ?? '',
    number: (row['verse'] as num?)?.toInt() ?? 0,
    text: row['text'] as String? ?? '',
    hasLexicon: false,
  );
}

BibleTestament testamentFromStorage(String value) {
  return switch (value) {
    'old' => BibleTestament.old,
    'new' => BibleTestament.newTestament,
    _ => BibleTestament.old,
  };
}

BibleBookCategory categoryFromStorage(String value) {
  return switch (value) {
    'law' => BibleBookCategory.law,
    'old_testament_history' => BibleBookCategory.oldTestamentHistory,
    'wisdom' => BibleBookCategory.wisdom,
    'major_prophets' => BibleBookCategory.majorProphets,
    'minor_prophets' => BibleBookCategory.minorProphets,
    'gospels' => BibleBookCategory.gospels,
    'acts' => BibleBookCategory.acts,
    'pauline_letters' => BibleBookCategory.paulineLetters,
    'general_letters' => BibleBookCategory.generalLetters,
    'apocalyptic' => BibleBookCategory.apocalyptic,
    _ => BibleBookCategory.law,
  };
}
