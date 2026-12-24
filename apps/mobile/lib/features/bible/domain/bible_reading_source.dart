/// Why the Bible reader is open. It decides whether reading counts as the
/// member's own progress: "continue reading" on the Study tab and the saved
/// scroll position.
enum BibleReadingSource {
  /// The member's own reading. Opening a chapter and each verse read aloud
  /// move "continue reading".
  personal,

  /// A reading plan day. The plan keeps its own progress, so neither opening
  /// its passages nor reading them aloud moves "continue reading".
  readingPlan;

  bool get countsAsPersonalProgress => this == personal;
}
