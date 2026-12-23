import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/study/application/study_annotation_actions.dart';
import 'package:mbc_walkwith/features/study/data/study_repository.dart';
import 'package:mbc_walkwith/features/study/domain/bible_book.dart';
import 'package:mbc_walkwith/features/study/domain/study_annotation.dart';

void main() {
  late _FakeStudyRepository repository;
  late ProviderContainer container;
  const chapterRequest = StudyAnnotationsRequest(bookId: 'jhn', chapter: 3);

  setUp(() async {
    repository = _FakeStudyRepository();
    container = ProviderContainer.test(
      overrides: [studyRepositoryProvider.overrideWithValue(repository)],
    );
    container.listen(readingProgressProvider('kjv').future, (_, _) {});
    container.listen(
      studyAnnotationsProvider(chapterRequest).future,
      (_, _) {},
    );
    await container.read(readingProgressProvider('kjv').future);
    await container.read(studyAnnotationsProvider(chapterRequest).future);
  });

  test('saved reading progress refreshes the continue-reading entry', () async {
    await container
        .read(studyAnnotationActionsProvider)
        .saveReadingProgress(bookId: 'jhn', chapter: 3);
    final progress = await container.read(
      readingProgressProvider('kjv').future,
    );

    expect(progress.chapter, 3);
    expect(repository.progressReads, 2);
  });

  test(
    'bookmark, highlight and note edits refresh chapter annotations',
    () async {
      final actions = container.read(studyAnnotationActionsProvider);

      await actions.setVerseBookmark(verseId: 'jhn.3.16', isBookmarked: true);
      await actions.setVerseHighlight(
        verseId: 'jhn.3.16',
        highlightColor: 'amber',
      );
      await actions.saveVerseNote(verseId: 'jhn.3.16', noteText: 'Loved');
      final annotation = (await container.read(
        studyAnnotationsProvider(chapterRequest).future,
      ))['jhn.3.16'];

      expect(annotation?.isBookmarked, isTrue);
      expect(annotation?.highlightColor, 'amber');
      expect(annotation?.noteText, 'Loved');
    },
  );
}

class _FakeStudyRepository implements StudyRepository {
  int progressReads = 0;
  int _chapter = 1;
  final Map<String, StudyVerseAnnotation> _annotations = {};

  @override
  Future<ReadingProgressEntry> getReadingProgress(String translationId) async {
    progressReads += 1;
    return ReadingProgressEntry(book: _john, chapter: _chapter);
  }

  @override
  Future<void> saveReadingProgress({
    required String bookId,
    required int chapter,
    String? verseId,
  }) async {
    _chapter = chapter;
  }

  @override
  Future<Map<String, StudyVerseAnnotation>> getChapterAnnotations(
    String bookId,
    int chapter,
  ) async => Map.of(_annotations);

  @override
  Future<void> setVerseBookmark({
    required String verseId,
    required bool isBookmarked,
  }) async {
    _edit(verseId, (current) => current.copyWith(isBookmarked: isBookmarked));
  }

  @override
  Future<void> setVerseHighlight({
    required String verseId,
    required String? highlightColor,
  }) async {
    _edit(
      verseId,
      (current) => current.copyWith(highlightColor: highlightColor),
    );
  }

  @override
  Future<void> saveVerseNote({
    required String verseId,
    required String noteText,
  }) async {
    _edit(verseId, (current) => current.copyWith(noteText: noteText));
  }

  void _edit(
    String verseId,
    StudyVerseAnnotation Function(StudyVerseAnnotation current) change,
  ) {
    _annotations[verseId] = change(
      _annotations[verseId] ?? StudyVerseAnnotation(verseId: verseId),
    );
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

const _john = BibleBook(
  id: 'jhn',
  testament: BibleTestament.newTestament,
  category: BibleBookCategory.gospels,
  nameZh: '约翰福音',
  nameEn: 'John',
  abbreviationZh: '约',
  abbreviationEn: 'John',
  chapterCount: 21,
  sortOrder: 43,
);
