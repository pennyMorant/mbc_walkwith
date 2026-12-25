import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/submission_id.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/features/care/application/care_actions.dart';
import 'package:mbc_walkwith/features/care/application/care_requests_provider.dart';
import 'package:mbc_walkwith/features/care/data/care_repository.dart';
import 'package:mbc_walkwith/features/care/domain/care_request.dart';
import 'package:mbc_walkwith/features/courses/application/course_actions.dart';
import 'package:mbc_walkwith/features/courses/application/course_providers.dart';
import 'package:mbc_walkwith/features/courses/data/course_repository.dart';
import 'package:mbc_walkwith/features/courses/domain/course_learning.dart';
import 'package:mbc_walkwith/features/groups/application/group_actions.dart';
import 'package:mbc_walkwith/features/groups/application/group_providers.dart';
import 'package:mbc_walkwith/features/groups/data/group_repository.dart';
import 'package:mbc_walkwith/features/groups/domain/ministry_group.dart';
import 'package:mbc_walkwith/features/prayer/application/prayer_actions.dart';
import 'package:mbc_walkwith/features/prayer/application/prayer_request_providers.dart';
import 'package:mbc_walkwith/features/prayer/data/prayer_repository.dart';
import 'package:mbc_walkwith/features/prayer/domain/prayer_feed.dart';
import 'package:mbc_walkwith/features/prayer/domain/prayer_request.dart';
import 'package:mbc_walkwith/features/serving/application/serving_actions.dart';
import 'package:mbc_walkwith/features/serving/application/serving_providers.dart';
import 'package:mbc_walkwith/features/serving/data/serving_repository.dart';
import 'package:mbc_walkwith/features/serving/domain/serving_assignment.dart';
import 'package:mbc_walkwith/features/serving/domain/serving_availability.dart';
import 'package:mbc_walkwith/features/serving/domain/serving_check_in.dart';

import 'member_session_test_support.dart';

void main() {
  test('group apply and withdraw refresh list, detail and my groups', () async {
    final repository = _CountingGroupRepository();
    final container = _container([
      groupRepositoryProvider.overrideWithValue(repository),
    ]);
    final watched = [
      ministryGroupsProvider.future,
      ministryGroupByIdProvider('friday-fellowship').future,
      myMinistryGroupsProvider.future,
    ];
    await _watchAll(container, watched);
    final group = (await container.read(ministryGroupsProvider.future)).value
        .firstWhere((group) => group.id == 'friday-fellowship');

    await container.read(groupActionsProvider).apply(group);
    await _watchAll(container, watched);
    expect(repository.reads, {'groups': 2, 'group': 2, 'mine': 2});

    await container.read(groupActionsProvider).withdraw(group);
    await _watchAll(container, watched);
    expect(repository.reads, {'groups': 3, 'group': 3, 'mine': 3});
  });

  test('course enrollment refreshes list, detail and my courses', () async {
    final repository = _CountingCourseRepository();
    final container = _container([
      courseRepositoryProvider.overrideWithValue(repository),
    ]);
    final watched = [
      coursesProvider.future,
      courseByIdProvider('foundations-course').future,
      myCoursesProvider.future,
    ];
    await _watchAll(container, watched);

    await container.read(courseActionsProvider).enroll('foundations-course');
    await _watchAll(container, watched);

    expect(repository.reads, {'courses': 2, 'course': 2, 'mine': 2});
  });

  test('serving actions refresh the list each response changes', () async {
    final repository = _CountingServingRepository();
    final container = _container([
      servingRepositoryProvider.overrideWithValue(repository),
    ]);
    final watched = [
      servingAssignmentsProvider.future,
      servingAvailabilityProvider.future,
      servingCheckInsProvider.future,
    ];
    await _watchAll(container, watched);
    final actions = container.read(servingActionsProvider);

    await actions.confirm('usher-assignment');
    await _watchAll(container, watched);
    expect(repository.reads, {
      'assignments': 2,
      'availability': 1,
      'checkIns': 1,
    });

    await actions.requestLeave('usher-assignment');
    await actions.checkIn('usher-assignment');
    await actions.addAvailability(
      ServingAvailabilityDraft(
        startsAt: DateTime.utc(2026, 1, 4, 9),
        endsAt: DateTime.utc(2026, 1, 4, 12),
        status: ServingAvailabilityStatus.available,
      ),
      submission: SubmissionId(),
    );
    await _watchAll(container, watched);
    expect(repository.reads, {
      'assignments': 3,
      'availability': 2,
      'checkIns': 2,
    });
  });

  _prayerAndCareTests();
}

void _prayerAndCareTests() {
  test('prayer submission refreshes public and member prayer lists', () async {
    final repository = _CountingPrayerRepository();
    final container = _container([
      prayerRepositoryProvider.overrideWithValue(repository),
    ]);
    final watched = [
      publicPrayerFeedProvider.future,
      sharedPrayerFeedProvider.future,
      memberPrayerRequestsProvider.future,
    ];
    await _watchAll(container, watched);

    await container
        .read(prayerActionsProvider)
        .submit(
          submission: SubmissionId(),
          title: 'Prayer',
          body: 'Please pray.',
          visibility: PrayerVisibility.members,
        );
    await _watchAll(container, watched);

    expect(repository.reads, {'public': 2, 'shared': 2, 'own': 2});
  });

  test('care submission refreshes my care requests', () async {
    final repository = _CountingCareRepository();
    final container = _container([
      careRepositoryProvider.overrideWithValue(repository),
    ]);
    await _watchAll(container, [careRequestsProvider.future]);

    await container
        .read(careActionsProvider)
        .submit(
          submission: SubmissionId(),
          title: 'Care',
          body: 'Please call.',
          privacyLevel: CarePrivacyLevel.pastoralOnly,
        );
    await _watchAll(container, [careRequestsProvider.future]);

    expect(repository.reads, 2);
  });
}

ProviderContainer _container(List<Object> overrides) {
  return ProviderContainer.test(
    overrides: [memberSessionOverride(_session), ...overrides.cast()],
  );
}

/// Keeps each provider alive and waits until all of them have loaded.
Future<void> _watchAll(
  ProviderContainer container,
  List<ProviderListenable<Future<Object?>>> providers,
) async {
  await Future.wait([
    for (final provider in providers)
      container.listen(provider, (_, _) {}).read(),
  ]);
}

class _CountingGroupRepository extends MockGroupRepository {
  final Map<String, int> reads = {'groups': 0, 'group': 0, 'mine': 0};

  @override
  Future<List<MinistryGroup>> getGroups(MemberSession? session) {
    reads.update('groups', (count) => count + 1);
    return super.getGroups(session);
  }

  @override
  Future<MinistryGroup> getGroup(String groupId, MemberSession? session) async {
    reads.update('group', (count) => count + 1);
    final groups = await super.getGroups(session);
    return groups.firstWhere((group) => group.id == groupId);
  }

  @override
  Future<List<MinistryGroup>> getMyGroups(MemberSession session) async {
    reads.update('mine', (count) => count + 1);
    final groups = await super.getGroups(session);
    return groups.where((group) => group.isMember).toList();
  }
}

class _CountingCourseRepository extends MockCourseRepository {
  final Map<String, int> reads = {'courses': 0, 'course': 0, 'mine': 0};

  @override
  Future<List<CourseLearning>> getCourses(MemberSession? session) {
    reads.update('courses', (count) => count + 1);
    return super.getCourses(session);
  }

  @override
  Future<CourseLearning> getCourse(String courseId, MemberSession? session) {
    reads.update('course', (count) => count + 1);
    return super.getCourse(courseId, session);
  }

  @override
  Future<List<CourseLearning>> getMyCourses(MemberSession session) {
    reads.update('mine', (count) => count + 1);
    return super.getMyCourses(session);
  }
}

class _CountingServingRepository extends MockServingRepository {
  final Map<String, int> reads = {
    'assignments': 0,
    'availability': 0,
    'checkIns': 0,
  };

  @override
  Future<List<ServingAssignment>> getAssignments(MemberSession session) {
    reads.update('assignments', (count) => count + 1);
    return super.getAssignments(session);
  }

  @override
  Future<List<ServingAvailability>> getAvailability(MemberSession session) {
    reads.update('availability', (count) => count + 1);
    return super.getAvailability(session);
  }

  @override
  Future<List<ServingCheckIn>> getCheckIns(MemberSession session) {
    reads.update('checkIns', (count) => count + 1);
    return super.getCheckIns(session);
  }
}

const _session = MemberSession(
  accessToken: 'member-token',
  member: MemberProfile(
    id: 'member-1',
    email: 'member@example.com',
    displayName: 'Member',
    roles: [MemberRole.member],
    appLocale: 'en',
    fellowshipGroupId: null,
    notificationSettings: MemberNotificationSettings.defaults,
  ),
);

class _CountingPrayerRepository extends MockPrayerRepository {
  final Map<String, int> reads = {'public': 0, 'shared': 0, 'own': 0};

  @override
  Future<PrayerRequestPage> fetchPublicRequests({String? cursor}) {
    reads.update('public', (count) => count + 1);
    return super.fetchPublicRequests(cursor: cursor);
  }

  @override
  Future<PrayerRequestPage> fetchSharedRequests(
    MemberSession session, {
    String? cursor,
  }) {
    reads.update('shared', (count) => count + 1);
    return super.fetchSharedRequests(session, cursor: cursor);
  }

  @override
  Future<List<PrayerRequest>> fetchOwnRequests(MemberSession session) {
    reads.update('own', (count) => count + 1);
    return super.fetchOwnRequests(session);
  }
}

class _CountingCareRepository extends MockCareRepository {
  int reads = 0;

  @override
  Future<List<CareRequest>> fetchMine(MemberSession session) {
    reads += 1;
    return super.fetchMine(session);
  }
}
