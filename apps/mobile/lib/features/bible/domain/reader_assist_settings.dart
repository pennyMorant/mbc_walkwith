/// Which study aids the Bible reader shows beside the text.
class ReaderAssistSettings {
  const ReaderAssistSettings({
    this.showChapterPeople = false,
    this.showChapterPlaces = false,
    this.showLexicon = true,
    this.showAiStudyHints = true,
    this.showHebrewParallel = false,
  });

  final bool showChapterPeople;
  final bool showChapterPlaces;
  final bool showLexicon;
  final bool showAiStudyHints;
  final bool showHebrewParallel;

  ReaderAssistSettings copyWith({
    bool? showChapterPeople,
    bool? showChapterPlaces,
    bool? showLexicon,
    bool? showAiStudyHints,
    bool? showHebrewParallel,
  }) {
    return ReaderAssistSettings(
      showChapterPeople: showChapterPeople ?? this.showChapterPeople,
      showChapterPlaces: showChapterPlaces ?? this.showChapterPlaces,
      showLexicon: showLexicon ?? this.showLexicon,
      showAiStudyHints: showAiStudyHints ?? this.showAiStudyHints,
      showHebrewParallel: showHebrewParallel ?? this.showHebrewParallel,
    );
  }
}
