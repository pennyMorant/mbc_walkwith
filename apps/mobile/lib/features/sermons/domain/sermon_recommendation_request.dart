class SermonRecommendationRequest {
  const SermonRecommendationRequest({
    required this.bookId,
    required this.chapter,
    this.verseId,
    this.limit = 3,
  });

  final String bookId;
  final int chapter;
  final String? verseId;
  final int limit;

  @override
  bool operator ==(Object other) {
    return identical(this, other) ||
        other is SermonRecommendationRequest &&
            runtimeType == other.runtimeType &&
            bookId == other.bookId &&
            chapter == other.chapter &&
            verseId == other.verseId &&
            limit == other.limit;
  }

  @override
  int get hashCode => Object.hash(bookId, chapter, verseId, limit);
}
