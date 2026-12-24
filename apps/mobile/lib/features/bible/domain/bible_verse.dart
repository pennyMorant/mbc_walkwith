class BibleVerse {
  const BibleVerse({
    required this.id,
    required this.number,
    required this.text,
    this.hasLexicon = false,
  });

  final String id;
  final int number;
  final String text;
  final bool hasLexicon;

  /// Whether the translation has text here. A pack keeps a verse it leaves
  /// out, such as Acts 8:37 in WEB, as a number with an empty text.
  bool get hasText => text.trim().isNotEmpty;
}
