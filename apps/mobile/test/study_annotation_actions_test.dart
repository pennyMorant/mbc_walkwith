import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/database/app_database.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/features/bible/application/study_annotation_actions.dart';
import 'package:mbc_walkwith/features/bible/application/study_annotation_providers.dart';
import 'package:mbc_walkwith/features/bible/data/local/study_annotation_store.dart';
import 'package:mbc_walkwith/features/bible/data/study_repository.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_book.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_requests.dart';
import 'package:mbc_walkwith/features/bible/domain/reading_progress_entry.dart';
import 'package:mbc_walkwith/features/bible/domain/study_annotation.dart';

import 'member_session_test_support.dart';
import 'test_database.dart';

void main() {
  const chapter = StudyAnnotationsRequest(bookId: 'jhn', chapter: 3);
  late AppDatabase database;
  late _StoreBackedStudyRepository repository;
  late ProviderContainer container;
  late LocalAppErrorReporter reporter;
  MemberSession? currentSession;

  setUp(() async {
    database = AppDatabase(openTestDatabaseConnection());
    addTearDown(database.close);
    repository = _StoreBackedStudyRepository(StudyAnnotationStore(database));
    currentSession = _memberA;
    reporter = LocalAppErrorReporter(logToConsole: false);
    container = ProviderContainer.test(
      overrides: [
        appErrorReporterProvider.overrideWithValue(reporter),
        memberSessionOverrideWith(() => currentSession),
        studyRepositoryProvider.overrideWithValue(repository),
      ],
    );
    container.listen(readingProgressProvider('kjv').future, (_, _) {});
    container.listen(studyAnnotationsProvider(chapter).future, (_, _) {});
    await container.read(readingProgressProvider('kjv').future);
    await container.read(studyAnnotationsProvider(chapter).future);
  });

  Future<void> signInAs(MemberSession? session) async {
    currentSession = session;
    container.invalidate(memberSessionProvider);
    await container.read(memberSessionProvider.future);
  }

  Future<StudyVerseAnnotation?> johnThreeSixteen() async {
    final annotations = await container.read(
      studyAnnotationsProvider(chapter).future,
    );
    return annotations['jhn.3.16'];
  }

  test('saved reading progress refreshes the continue-reading entry', () async {
    await container
        .read(studyAnnotationActionsProvider)
        .saveReadingProgress(bookId: 'jhn', chapter: 3);
    final progress = await container.read(
      readingProgressProvider('kjv').future,
    );

    expect(progress.chapter, 3);
    expect(repository.progressReads, 2);
    expect(reporter.recentReports, isEmpty);
  });

  test('a local write that fails is reported and rethrown', () async {
    final actions = container.read(studyAnnotationActionsProvider);
    repository.writeError = StateError('database is locked');

    await expectLater(
      actions.saveReadingProgress(bookId: 'jhn', chapter: 3),
      throwsStateError,
    );
    // A second failure: one error object is reported once.
    repository.writeError = StateError('database is locked');
    await expectLater(
      actions.saveVerseNote(verseId: 'jhn.3.16', noteText: 'Kept'),
      throwsStateError,
    );

    expect(reporter.recentReports.map((report) => report.context), [
      'saving reading progress',
      'saving a private verse note',
    ]);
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
      final annotation = await johnThreeSixteen();

      expect(annotation?.isBookmarked, isTrue);
      expect(annotation?.highlightColor, 'amber');
      expect(annotation?.noteText, 'Loved');

      await actions.setVerseBookmark(verseId: 'jhn.3.16', isBookmarked: false);
      await actions.setVerseHighlight(
        verseId: 'jhn.3.16',
        highlightColor: null,
      );
      await actions.saveVerseNote(verseId: 'jhn.3.16', noteText: ' ');
      expect(await johnThreeSixteen(), isNull);
    },
  );

  test(
    'another account never sees this account annotations or progress',
    () async {
      final actions = container.read(studyAnnotationActionsProvider);
      await actions.setVerseBookmark(verseId: 'jhn.3.16', isBookmarked: true);
      await actions.saveVerseNote(verseId: 'jhn.3.16', noteText: 'Member A');
      await actions.saveReadingProgress(bookId: 'jhn', chapter: 3);

      await signInAs(_memberB);
      expect(await johnThreeSixteen(), isNull);
      expect(
        (await container.read(readingProgressProvider('kjv').future)).chapter,
        1,
      );

      await signInAs(null);
      expect(await johnThreeSixteen(), isNull);

      await signInAs(_memberA);
      final annotation = await johnThreeSixteen();
      expect(annotation?.isBookmarked, isTrue);
      expect(annotation?.noteText, 'Member A');
      expect(
        (await container.read(readingProgressProvider('kjv').future)).chapter,
        3,
      );
    },
  );
}

/// Real annotation store over a test database; reading progress is kept in
/// memory per account because it also needs Bible book metadata.
class _StoreBackedStudyRepository implements StudyRepository {
  _StoreBackedStudyRepository(this._store);

  final StudyAnnotationStore _store;
  final Map<String, int> _chapterByAccount = {};
  int progressReads = 0;

  /// When set, saving progress or a note fails with it.
  Object? writeError;

  @override
  Future<ReadingProgressEntry> getReadingProgress({
    required String accountKey,
    required String translationId,
  }) async {
    progressReads += 1;
    return ReadingProgressEntry(
      book: _john,
      chapter: _chapterByAccount[accountKey] ?? 1,
    );
  }

  @override
  Future<void> saveReadingProgress({
    required String accountKey,
    required String bookId,
    required int chapter,
    String? verseId,
  }) async {
    if (writeError case final error?) {
      throw error;
    }
    _chapterByAccount[accountKey] = chapter;
  }

  @override
  Future<Map<String, StudyVerseAnnotation>> getChapterAnnotations({
    required String accountKey,
    required String bookId,
    required int chapter,
  }) {
    return _store.getChapterAnnotations(
      accountKey: accountKey,
      bookId: bookId,
      chapter: chapter,
    );
  }

  @override
  Future<void> setVerseBookmark({
    required String accountKey,
    required String verseId,
    required bool isBookmarked,
  }) {
    return _store.setVerseBookmark(
      accountKey: accountKey,
      verseId: verseId,
      isBookmarked: isBookmarked,
    );
  }

  @override
  Future<void> setVerseHighlight({
    required String accountKey,
    required String verseId,
    required String? highlightColor,
  }) {
    return _store.setVerseHighlight(
      accountKey: accountKey,
      verseId: verseId,
      highlightColor: highlightColor,
    );
  }

  @override
  Future<void> saveVerseNote({
    required String accountKey,
    required String verseId,
    required String noteText,
  }) async {
    if (writeError case final error?) {
      throw error;
    }
    return _store.saveVerseNote(
      accountKey: accountKey,
      verseId: verseId,
      noteText: noteText,
    );
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

MemberSession _member(String id) {
  return MemberSession(
    accessToken: 'token-$id',
    member: MemberProfile(
      id: id,
      email: '$id@example.com',
      displayName: 'Member $id',
      roles: const [MemberRole.member],
      appLocale: 'en',
      fellowshipGroupId: null,
      notificationSettings: MemberNotificationSettings.defaults,
    ),
  );
}

final _memberA = _member('a');
final _memberB = _member('b');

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
