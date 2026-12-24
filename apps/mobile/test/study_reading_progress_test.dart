import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/identity/local_account_key.dart';
import 'package:mbc_walkwith/core/identity/member_scoped_value.dart';
import 'package:mbc_walkwith/features/bible/application/study_annotation_providers.dart';
import 'package:mbc_walkwith/features/bible/data/study_repository.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_book.dart';
import 'package:mbc_walkwith/features/bible/domain/reading_progress_entry.dart';
import 'package:mbc_walkwith/features/study/application/study_reading_progress_provider.dart';

/// The Study home continues the account's own reading: kept through a
/// reload that fails, and never the previous account's after a sign-in
/// change while the next account's loads.
void main() {
  test('the Study home continues only the account\'s own reading', () async {
    var account = 'member:a';
    final store = _ReadingProgressStore();
    final container = ProviderContainer.test(
      retry: (_, _) => null,
      overrides: [
        studyRepositoryProvider.overrideWithValue(store),
        localAccountKeyProvider.overrideWith((ref) async => account),
      ],
    );
    final progress = studyReadingProgressProvider('web');
    container.listen(localAccountKeyProvider, (_, _) {});
    container.listen(progress, (_, _) {});
    int? shownChapter() => container
        .read(progress)
        .memberStateFor(container.read(localAccountKeyProvider))
        .value
        ?.chapter;
    await container.read(progress.future);
    expect(shownChapter(), 8);

    store.failing = true;
    container.invalidate(readingProgressProvider('web'));
    await _settle();
    expect(container.read(progress).hasError, isTrue);
    expect(shownChapter(), 8);

    store.failing = false;
    account = 'member:b';
    container.invalidate(localAccountKeyProvider);
    await _settle();
    expect(container.read(progress).value?.value.chapter, 8);
    expect(shownChapter(), isNull);

    store.memberB.complete();
    await _settle();
    expect(shownChapter(), 3);
  });
}

Future<void> _settle() async {
  for (var turn = 0; turn < 10; turn += 1) {
    await Future<void>.delayed(Duration.zero);
  }
}

/// Member A read up to Romans 8; member B's progress (Romans 3) answers
/// once [memberB] completes. Every read fails while [failing] is set.
class _ReadingProgressStore extends Fake implements StudyRepository {
  var failing = false;
  final memberB = Completer<void>();

  @override
  Future<ReadingProgressEntry> getReadingProgress({
    required String accountKey,
    required String translationId,
  }) async {
    if (failing) {
      throw StateError('the local store could not be read');
    }
    if (accountKey == 'member:a') {
      return const ReadingProgressEntry(book: _romans, chapter: 8);
    }
    await memberB.future;
    return const ReadingProgressEntry(book: _romans, chapter: 3);
  }
}

const _romans = BibleBook(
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
