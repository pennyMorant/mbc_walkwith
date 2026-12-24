import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/identity/external_user_identity_repository.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/settings/app_settings.dart';
import 'package:mbc_walkwith/core/settings/app_settings_repository.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/care/data/care_repository.dart';
import 'package:mbc_walkwith/features/courses/data/course_repository.dart';
import 'package:mbc_walkwith/features/courses/domain/course_learning.dart';
import 'package:mbc_walkwith/features/groups/data/group_repository.dart';
import 'package:mbc_walkwith/features/groups/domain/ministry_group.dart';
import 'package:mbc_walkwith/features/life/data/life_repository.dart';
import 'package:mbc_walkwith/features/mine/presentation/mine_tab.dart';
import 'package:mbc_walkwith/features/mine/presentation/widgets/member_profile_summary_card.dart';
import 'package:mbc_walkwith/features/prayer/data/prayer_repository.dart';
import 'package:mbc_walkwith/features/reading_plans/data/mock_reading_plan_repository.dart';
import 'package:mbc_walkwith/features/reading_plans/data/reading_plan_repository.dart';
import 'package:mbc_walkwith/features/serving/data/serving_repository.dart';
import 'package:mbc_walkwith/features/serving/domain/serving_assignment.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'life_test_fakes.dart';
import 'member_switch_test_support.dart';

/// After one member signs out and another signs in, Mine and the profile
/// show only the new member's participation: unknown ("—") while it loads
/// and when it fails, never the previous member's group and counts, and
/// never "no group" or zero for what is not known.
void main() {
  for (final screenCloses in [false, true]) {
    final screen = screenCloses
        ? 'the screen opens again after the switch'
        : 'the screen stays open';

    testWidgets('Mine shows unknown for the next member while their lists '
        'load and after they fail ($screen)', (tester) async {
      final accounts = MemberSwitch(screenCloses: screenCloses);
      await _pump(tester, accounts, const MineTab());
      expect(find.text('Young adults'), findsOneWidget);
      expect(find.text('2 classes'), findsOneWidget);
      expect(find.text('1 serving role'), findsOneWidget);

      await accounts.toMemberB(tester);
      expect(accounts.memberBRequests, unorderedEquals(_allLists));
      _expectOnlyUnknown(groupTile: true);

      accounts.gate.completeError(memberSwitchOffline);
      await tester.pumpAndSettle();
      _expectOnlyUnknown(groupTile: true);
    });

    testWidgets('the profile hides the group row for the next member while '
        'their groups load and after they fail ($screen)', (tester) async {
      final accounts = MemberSwitch(screenCloses: screenCloses);
      await _pump(tester, accounts, const _CurrentMemberProfile());
      expect(find.text('Young adults'), findsOneWidget);

      await accounts.toMemberB(tester);
      expect(find.text(memberSwitchB.member.email), findsOneWidget);
      expect(accounts.memberBRequests, unorderedEquals(_allLists));
      _expectOnlyUnknown(groupTile: false);

      accounts.gate.completeError(memberSwitchOffline);
      await tester.pumpAndSettle();
      _expectOnlyUnknown(groupTile: false);
    });
  }

  testWidgets('Mine shows the next member\'s own lists once they load', (
    tester,
  ) async {
    final accounts = MemberSwitch();
    await _pump(tester, accounts, const MineTab());

    await accounts.toMemberB(tester);
    accounts.gate.complete();
    await tester.pumpAndSettle();

    expect(find.text('Young adults'), findsNothing);
    expect(find.text('No group'), findsOneWidget);
    expect(find.text('0 classes'), findsOneWidget);
    expect(find.text('0 serving roles'), findsOneWidget);
  });
}

const _allLists = ['groups', 'courses', 'serving'];

/// Nothing of member A's, and no "none" or zero: only the unknown mark on
/// Mine's tiles, or no group row on the profile.
void _expectOnlyUnknown({required bool groupTile}) {
  expect(find.text('Young adults'), findsNothing);
  expect(find.text('2 classes'), findsNothing);
  expect(find.text('1 serving role'), findsNothing);
  expect(find.text('No group'), findsNothing);
  expect(find.textContaining(RegExp(r'^0 ')), findsNothing);
  if (groupTile) {
    expect(find.text('—'), findsNWidgets(3));
  } else {
    expect(find.text('Group'), findsNothing);
  }
}

Future<void> _pump(
  WidgetTester tester,
  MemberSwitch accounts,
  Widget screen,
) async {
  SharedPreferences.setMockInitialValues({});
  final preferences = await SharedPreferences.getInstance();
  await tester.pumpWidget(
    lifeTestApp(
      overrides: [
        sharedPreferencesProvider.overrideWithValue(preferences),
        accounts.sessionOverride,
        appSettingsProvider.overrideWith((ref) async => AppSettings.defaults),
        lifeRepositoryProvider.overrideWithValue(FakeLifeRepository()),
        groupRepositoryProvider.overrideWithValue(_Groups(accounts)),
        courseRepositoryProvider.overrideWithValue(_Courses(accounts)),
        servingRepositoryProvider.overrideWithValue(_Serving(accounts)),
        careRepositoryProvider.overrideWithValue(FakeCareRepository()),
        prayerRepositoryProvider.overrideWithValue(FakePrayerRepository()),
        externalUserIdProvider.overrideWith((ref) async => 'ext-test'),
        readingPlanRepositoryProvider.overrideWithValue(
          MockReadingPlanRepository(),
        ),
      ],
      home: accounts.page(screen),
    ),
  );
  await tester.pumpAndSettle();
}

/// The profile summary of whoever is signed in, as the profile page shows
/// it.
class _CurrentMemberProfile extends ConsumerWidget {
  const _CurrentMemberProfile();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final member = ref.watch(memberSessionProvider).value?.member;
    return member == null
        ? const SizedBox()
        : MemberProfileSummaryCard(member: member);
  }
}

class _Groups extends FakeGroupRepository {
  _Groups(this.accounts);

  final MemberSwitch accounts;

  @override
  Future<List<MinistryGroup>> getMyGroups(MemberSession session) =>
      accounts.answer(
        session,
        'groups',
        forMemberA: [_youngAdults],
        forMemberB: const [],
      );
}

class _Courses extends FakeCourseRepository {
  _Courses(this.accounts);

  final MemberSwitch accounts;

  @override
  Future<List<CourseLearning>> getMyCourses(MemberSession session) =>
      accounts.answer(
        session,
        'courses',
        forMemberA: [_enrolled('course-1'), _enrolled('course-2')],
        forMemberB: const [],
      );
}

class _Serving extends FakeServingRepository {
  _Serving(this.accounts);

  final MemberSwitch accounts;

  @override
  Future<List<ServingAssignment>> getAssignments(MemberSession session) =>
      accounts.answer(
        session,
        'serving',
        forMemberA: [lifeTestAssignment],
        forMemberB: const [],
      );
}

const _youngAdults = MinistryGroup(
  id: 'group-a',
  name: 'Young adults',
  description: '',
  meetingTime: '',
  location: '',
  leaderName: '',
  visibility: VisibilityLevel.members,
  status: MinistryGroupStatus.active,
  capacity: null,
  memberCount: 3,
  myApplicationId: null,
  myApplicationStatus: null,
  myMembershipStatus: GroupMembershipStatus.active,
);

CourseLearning _enrolled(String id) => CourseLearning(
  id: id,
  title: 'Course $id',
  description: '',
  teacherName: '',
  location: '',
  scheduleText: '',
  visibility: VisibilityLevel.members,
  status: CourseStatus.inProgress,
  capacity: null,
  enrolledCount: 1,
  lessonCount: 1,
  myEnrollmentStatus: CourseEnrollmentStatus.enrolled,
  myCompletedLessonCount: 0,
  lessons: const [],
);
