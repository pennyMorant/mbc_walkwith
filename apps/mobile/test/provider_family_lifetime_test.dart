import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/identity/current_member.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/features/bible/application/bible_knowledge_providers.dart';
import 'package:mbc_walkwith/features/bible/application/bible_text_providers.dart';
import 'package:mbc_walkwith/features/bible/application/study_annotation_providers.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_requests.dart';
import 'package:mbc_walkwith/features/courses/application/course_providers.dart';
import 'package:mbc_walkwith/features/groups/application/group_providers.dart';
import 'package:mbc_walkwith/features/groups/data/group_repository.dart';
import 'package:mbc_walkwith/features/groups/domain/ministry_group.dart';
import 'package:mbc_walkwith/features/life/application/life_post_providers.dart';
import 'package:mbc_walkwith/features/reading_plans/application/reading_plan_providers.dart';
import 'package:mbc_walkwith/features/sermons/application/sermon_offline_audio_providers.dart';
import 'package:mbc_walkwith/features/sermons/data/local/sermon_audio_cache_manager.dart';
import 'package:mbc_walkwith/features/bible/data/study_repository.dart';
import 'package:mbc_walkwith/features/bible/domain/bible_verse.dart';
import 'package:mbc_walkwith/features/sermons/domain/sermon_offline_audio.dart';
import 'package:mbc_walkwith/features/serving/application/serving_providers.dart';

import 'member_session_test_support.dart';

void main() {
  test('per-id families are autoDispose; kept-alive ones are bounded', () {
    final autoDisposed = <ProviderOrFamily>[
      bibleBookProvider,
      bibleChapterVersesProvider,
      readingProgressProvider,
      studyAnnotationsProvider,
      readingPlanAssignmentDetailProvider,
      readingPlanDaysProvider,
      sermonAudioDownloadProvider,
      servingAssignmentByIdProvider,
      courseByIdProvider,
      ministryGroupByIdProvider,
      groupMaterialAssignmentsProvider,
      lifePostListProvider,
      latestLifeBulletinProvider,
      lifePostByIdProvider,
    ];
    final keptAlive = <ProviderOrFamily>[
      bibleBooksProvider,
      biblePeopleProvider,
      biblePlacesProvider,
    ];

    for (final family in autoDisposed) {
      expect(family.isAutoDispose, isTrue, reason: '$family');
    }
    for (final family in keptAlive) {
      expect(family.isAutoDispose, isFalse, reason: '$family');
    }
  });

  _groupDetailTests();
  _sermonDownloadTests();
  _chapterWindowTests();
}

void _groupDetailTests() {
  final provider = ministryGroupByIdProvider(_groupId);

  test('a group detail is released with its last listener', () async {
    final repository = _RecordingGroupRepository();
    final container = _groupContainer(
      repository,
      memberSessionOverride(_memberA),
    );

    final page = container.listen(provider.future, (_, _) {});
    await page.read();
    expect(container.exists(provider), isTrue);

    page.close();
    await container.pump();
    expect(container.exists(provider), isFalse);

    await container.listen(provider.future, (_, _) {}).read();
    expect(repository.sessions, [_memberA, _memberA]);
  });

  test('a one-off read still returns the group after it is released', () async {
    final restore = Completer<MemberSession?>();
    final repository = _RecordingGroupRepository();
    final container = _groupContainer(
      repository,
      memberSessionOverrideWith(() => restore.future),
    );
    // The App shell watches the session the whole time.
    container.listen(currentMemberProvider, (_, _) {});

    final group = container.read(provider.future);
    await container.pump();
    expect(container.exists(provider), isFalse);

    restore.complete(_memberA);
    expect((await group).value.id, _groupId);
    expect(repository.sessions, [_memberA]);
  });

  test('pull-to-refresh completes when the page closes meanwhile', () async {
    final repository = _RecordingGroupRepository();
    final container = _groupContainer(
      repository,
      memberSessionOverride(_memberA),
    );
    final page = container.listen(provider.future, (_, _) {});
    await page.read();

    final refreshed = container.refresh(provider.future);
    page.close();
    await container.pump();
    expect(container.exists(provider), isFalse);

    expect((await refreshed).value.id, _groupId);
    expect(repository.sessions, [_memberA, _memberA]);
  });

  test('a watched group reloads for the next account', () async {
    MemberSession? current = _memberA;
    final repository = _RecordingGroupRepository();
    final container = _groupContainer(
      repository,
      memberSessionOverrideWith(() => current),
    );
    container.listen(provider.future, (_, _) {});
    await container.read(provider.future);

    current = _memberB;
    container.invalidate(memberSessionProvider);
    await container.read(memberSessionProvider.future);
    await container.read(provider.future);

    expect(repository.sessions, [_memberA, _memberB]);
  });
}

void _sermonDownloadTests() {
  test('a sermon row that goes away ends its download state stream', () async {
    final manager = _FakeSermonAudioCacheManager();
    final container = ProviderContainer.test(
      overrides: [sermonAudioCacheManagerProvider.overrideWithValue(manager)],
    );
    final provider = sermonAudioDownloadProvider((
      sermonId: 'sermon-1',
      audioUrl: null,
    ));

    final row = container.listen(provider, (_, _) {});
    expect(manager.states.hasListener, isTrue);

    row.close();
    await container.pump();
    expect(container.exists(provider), isFalse);
    expect(manager.states.hasListener, isFalse);
  });
}

void _chapterWindowTests() {
  const second = Duration(seconds: 1);
  final provider = bibleChapterVersesProvider(
    const BibleChapterRequest(bookId: 'jhn', chapter: 3, translationId: 'web'),
  );

  testWidgets('chapter text stays for the reader window, then is released', (
    tester,
  ) async {
    final repository = _CountingStudyRepository();
    final container = _studyContainer(repository);

    // The adjacent-chapter prefetch reads the chapter without listening.
    final prefetched = container.read(provider.future);
    await tester.pump();
    expect(await prefetched, hasLength(1));

    await tester.pump(bibleReaderCacheWindow - second);
    expect(container.exists(provider), isTrue);

    // Opening the chapter reuses it and stops the countdown.
    final reader = container.listen(provider, (_, _) {});
    expect(reader.read().value, hasLength(1));
    await tester.pump(bibleReaderCacheWindow * 2);
    expect(container.exists(provider), isTrue);
    expect(repository.chapterReads, 1);

    // Leaving the chapter starts the countdown again.
    reader.close();
    await tester.pump(bibleReaderCacheWindow - second);
    expect(container.exists(provider), isTrue);
    await tester.pump(second);
    expect(container.exists(provider), isFalse);

    final reread = container.read(provider.future);
    await tester.pump();
    await reread;
    expect(repository.chapterReads, 2);
    container.dispose();
  });

  testWidgets('invalidated chapter text does not wait for the window', (
    tester,
  ) async {
    final container = _studyContainer(_CountingStudyRepository());
    final read = container.read(provider.future);
    await tester.pump();
    await read;

    container.invalidate(provider);
    // Runs the dispose task Riverpod schedules on a zero-length timer.
    await tester.pump(Duration.zero);
    expect(container.exists(provider), isFalse);
    container.dispose();
  });
}

ProviderContainer _groupContainer(
  GroupRepository repository,
  Override session,
) {
  return ProviderContainer.test(
    overrides: [session, groupRepositoryProvider.overrideWithValue(repository)],
  );
}

ProviderContainer _studyContainer(StudyRepository repository) {
  final container = ProviderContainer(
    overrides: [studyRepositoryProvider.overrideWithValue(repository)],
  );
  addTearDown(container.dispose);
  return container;
}

class _RecordingGroupRepository extends MockGroupRepository {
  final List<MemberSession?> sessions = [];

  @override
  Future<MinistryGroup> getGroup(String groupId, MemberSession? session) {
    sessions.add(session);
    return super.getGroup(groupId, session);
  }
}

class _FakeSermonAudioCacheManager implements SermonAudioCacheManager {
  final states = StreamController<SermonAudioDownloadState>();

  @override
  Stream<SermonAudioDownloadState> watchState(
    String sermonId, {
    String? expectedUrl,
  }) {
    return states.stream;
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _CountingStudyRepository implements StudyRepository {
  int chapterReads = 0;

  @override
  Future<List<BibleVerse>> getChapterVerses(
    String bookId,
    int chapter,
    String translationId,
  ) async {
    chapterReads += 1;
    return const [BibleVerse(id: 'jhn.3.16', number: 16, text: 'For God')];
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

const _groupId = 'friday-fellowship';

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
