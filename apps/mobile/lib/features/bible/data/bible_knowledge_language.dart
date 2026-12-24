/// The language the Bible people and places data is written in for one
/// translation: its names and aliases are the words of that translation's
/// text, so a reader can find them in it.
///
/// The data covers `web`, `cuvs` and `cuvt`, the translations the backend's
/// `bibleTranslationIds` accepts. Any other translation, such as the Spanish
/// `rvr1909`, has none: the repositories return no people or places for it
/// without asking the backend, and the reader highlights none, instead of
/// matching English names against Spanish text.
enum BibleKnowledgeLanguage {
  english(locale: 'en', fieldSuffix: 'En', overviewTitle: 'Overview'),
  simplifiedChinese(
    locale: 'zh-Hans',
    fieldSuffix: 'ZhHans',
    overviewTitle: '简介',
  ),
  traditionalChinese(
    locale: 'zh-Hant',
    fieldSuffix: 'ZhHant',
    overviewTitle: '簡介',
  );

  const BibleKnowledgeLanguage({
    required this.locale,
    required this.fieldSuffix,
    required this.overviewTitle,
  });

  /// The `locale` the backend's Bible knowledge API takes.
  final String locale;

  /// The suffix of the localized fields of the bundled assets (`nameEn`).
  final String fieldSuffix;

  /// The title of a section that has none of its own.
  final String overviewTitle;

  /// The language of the data for [translationId], or null when the data has
  /// none for it.
  static BibleKnowledgeLanguage? forTranslation(String translationId) {
    return switch (translationId) {
      'web' => english,
      'cuvs' => simplifiedChinese,
      'cuvt' => traditionalChinese,
      _ => null,
    };
  }
}
