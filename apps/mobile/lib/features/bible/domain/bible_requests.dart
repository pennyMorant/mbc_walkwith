// The keys the Bible text, search and annotation providers are read by.

class BibleBookRequest {
  const BibleBookRequest({required this.bookId, required this.translationId});

  final String bookId;
  final String translationId;

  @override
  bool operator ==(Object other) {
    return identical(this, other) ||
        other is BibleBookRequest &&
            runtimeType == other.runtimeType &&
            bookId == other.bookId &&
            translationId == other.translationId;
  }

  @override
  int get hashCode => Object.hash(bookId, translationId);
}

class BibleChapterRequest {
  const BibleChapterRequest({
    required this.bookId,
    required this.chapter,
    required this.translationId,
  });

  final String bookId;
  final int chapter;
  final String translationId;

  @override
  bool operator ==(Object other) {
    return identical(this, other) ||
        other is BibleChapterRequest &&
            runtimeType == other.runtimeType &&
            bookId == other.bookId &&
            chapter == other.chapter &&
            translationId == other.translationId;
  }

  @override
  int get hashCode => Object.hash(bookId, chapter, translationId);
}

class BibleSearchRequest {
  const BibleSearchRequest({
    required this.query,
    required this.translationId,
    this.limit = 30,
  });

  final String query;
  final String translationId;
  final int limit;

  @override
  bool operator ==(Object other) {
    return identical(this, other) ||
        other is BibleSearchRequest &&
            runtimeType == other.runtimeType &&
            query == other.query &&
            translationId == other.translationId &&
            limit == other.limit;
  }

  @override
  int get hashCode => Object.hash(query, translationId, limit);
}

class StudyAnnotationsRequest {
  const StudyAnnotationsRequest({required this.bookId, required this.chapter});

  final String bookId;
  final int chapter;

  @override
  bool operator ==(Object other) {
    return identical(this, other) ||
        other is StudyAnnotationsRequest &&
            runtimeType == other.runtimeType &&
            bookId == other.bookId &&
            chapter == other.chapter;
  }

  @override
  int get hashCode => Object.hash(bookId, chapter);
}
