import 'package:flutter/material.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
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
import 'package:mbc_walkwith/features/life/domain/member_participation.dart';
import 'package:mbc_walkwith/features/life/presentation/life_tab.dart';
import 'package:mbc_walkwith/features/mine/presentation/mine_tab.dart';
import 'package:mbc_walkwith/features/mine/presentation/widgets/member_profile_summary_card.dart';
import 'package:mbc_walkwith/features/prayer/data/prayer_repository.dart';
import 'package:mbc_walkwith/features/reading_plans/data/mock_reading_plan_repository.dart';
import 'package:mbc_walkwith/features/reading_plans/data/reading_plan_repository.dart';
import 'package:mbc_walkwith/features/serving/data/serving_repository.dart';
import 'package:mbc_walkwith/features/serving/domain/serving_assignment.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'life_test_fakes.dart';
import 'member_session_test_support.dart';

/// The Life hub and Mine count the member's groups, courses and serving from
/// the member's own lists with one rule, and never show the profile's
/// `fellowshipGroupId`.
void main() {
  test('one rule counts what the member takes part in', () {
    final participation = MemberParticipation(
      groups: [
        _group('group-a', 'Young adults', GroupMembershipStatus.leader),
        _group('group-b', 'Choir', GroupMembershipStatus.active),
        _group('group-c', 'Old group', GroupMembershipStatus.inactive),
      ],
      courses: [
        _course('enrolled', CourseEnrollmentStatus.enrolled),
        _course('submitted', CourseEnrollmentStatus.submitted),
        _course('waitlisted', CourseEnrollmentStatus.waitlisted),
        _course('completed', CourseEnrollmentStatus.completed),
        _course('cancelled', CourseEnrollmentStatus.cancelled),
        _course('catalog-only', null),
      ],
      servingAssignments: [
        _assignment('a', ServingAssignmentStatus.scheduled),
        _assignment('b', ServingAssignmentStatus.confirmed),
        _assignment('c', ServingAssignmentStatus.cancelled),
      ],
    );

    expect(participation.groupCount, 2);
    expect(participation.groups!.map((group) => group.name), [
      'Young adults',
      'Choir',
    ]);
    expect(participation.courseCount, 4);
    expect(participation.servingCount, 2);
    expect(participation.servingAwaitingResponseCount, 1);
  });

  testWidgets('the Life hub counts the member\'s own courses and groups like '
      'Mine, not the first page of the catalog', (tester) async {
    await _pumpTab(tester, const LifeTab());

    expect(find.text('My groups · 1'), findsOneWidget);
    expect(find.text('2 classes'), findsOneWidget);
    expect(find.text('Pending · 1'), findsOneWidget);
  });

  testWidgets('Mine shows the same counts and the group name', (tester) async {
    await _pumpTab(tester, const MineTab());

    expect(find.text('Young adults'), findsOneWidget);
    expect(find.text('2 classes'), findsOneWidget);
    expect(find.text('1 serving role'), findsOneWidget);
  });

  testWidgets('Mine never shows the profile\'s group ID, nor "no group" for '
      'a group it cannot find', (tester) async {
    await _pumpTab(tester, const MineTab(), myGroups: const []);

    expect(find.text(_groupIdMember.member.fellowshipGroupId!), findsNothing);
    expect(find.text('No group'), findsNothing);
    // The group tile shows the unknown mark; the other tiles still count.
    expect(find.text('—'), findsOneWidget);
    expect(find.text('2 classes'), findsOneWidget);
  });

  testWidgets('a failing list leaves the other counts on Mine', (tester) async {
    await _pumpTab(tester, const MineTab(), failing: _FailingList.serving);

    expect(find.text('Young adults'), findsOneWidget);
    expect(find.text('2 classes'), findsOneWidget);
    expect(find.text('—'), findsOneWidget);
  });

  testWidgets('a failing list leaves the other counts on the Life hub', (
    tester,
  ) async {
    await _pumpTab(tester, const LifeTab(), failing: _FailingList.courses);

    expect(find.text('My groups · 1'), findsOneWidget);
    expect(find.text('2 classes'), findsNothing);
    expect(find.text('Pending · 1'), findsOneWidget);
  });

  testWidgets('Mine says "no group" for a member without one', (tester) async {
    await _pumpTab(
      tester,
      const MineTab(),
      member: _memberWithGroup(null),
      myGroups: const [],
    );

    expect(find.text('No group'), findsOneWidget);
  });

  testWidgets('Mine and the profile name the same group: the member\'s '
      'fellowship group before other groups', (tester) async {
    final member = _memberWithGroup('group-b');
    final groups = [
      _youngAdults,
      _group('group-b', 'Choir', GroupMembershipStatus.active),
    ];
    await _pumpTab(tester, const MineTab(), member: member, myGroups: groups);
    expect(find.text('Choir'), findsOneWidget);
    expect(find.text('Young adults'), findsNothing);

    await tester.pumpWidget(const SizedBox());
    await tester.pumpWidget(
      lifeTestApp(
        overrides: _overrides(member: member, myGroups: groups),
        home: Scaffold(body: MemberProfileSummaryCard(member: member.member)),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Choir'), findsOneWidget);
  });

  testWidgets('the profile summary shows the member\'s group name, not its '
      'ID', (tester) async {
    await tester.pumpWidget(
      lifeTestApp(
        overrides: _overrides(myGroups: [_youngAdults]),
        home: Scaffold(
          body: MemberProfileSummaryCard(member: _groupIdMember.member),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Young adults'), findsOneWidget);
    expect(find.text(_groupIdMember.member.fellowshipGroupId!), findsNothing);
  });
}

/// A member list whose request fails.
enum _FailingList { courses, serving }

Future<void> _pumpTab(
  WidgetTester tester,
  Widget home, {
  MemberSession member = _groupIdMember,
  List<MinistryGroup>? myGroups,
  _FailingList? failing,
}) async {
  SharedPreferences.setMockInitialValues({});
  final preferences = await SharedPreferences.getInstance();
  await tester.pumpWidget(
    lifeTestApp(
      overrides: [
        sharedPreferencesProvider.overrideWithValue(preferences),
        ..._overrides(
          member: member,
          myGroups: myGroups ?? [_youngAdults],
          failing: failing,
        ),
      ],
      home: home,
    ),
  );
  await tester.pumpAndSettle();
}

List<Override> _overrides({
  MemberSession member = _groupIdMember,
  required List<MinistryGroup> myGroups,
  _FailingList? failing,
}) => [
  memberSessionOverride(member),
  appSettingsProvider.overrideWith((ref) async => AppSettings.defaults),
  lifeRepositoryProvider.overrideWithValue(FakeLifeRepository()),
  // The visible catalogs know nothing about this member's participation.
  groupRepositoryProvider.overrideWithValue(
    FakeGroupRepository(groups: [lifeTestGroup()], myGroups: myGroups),
  ),
  courseRepositoryProvider.overrideWithValue(
    failing == _FailingList.courses
        ? _FailingCourses()
        : FakeCourseRepository(
            courses: [lifeTestCourse],
            myCourses: [
              _course('enrolled', CourseEnrollmentStatus.enrolled),
              _course('waitlisted', CourseEnrollmentStatus.waitlisted),
            ],
          ),
  ),
  servingRepositoryProvider.overrideWithValue(
    failing == _FailingList.serving
        ? _FailingServing()
        : FakeServingRepository(assignments: [lifeTestAssignment]),
  ),
  careRepositoryProvider.overrideWithValue(FakeCareRepository()),
  prayerRepositoryProvider.overrideWithValue(FakePrayerRepository()),
  externalUserIdProvider.overrideWith((ref) async => 'ext-test'),
  readingPlanRepositoryProvider.overrideWithValue(MockReadingPlanRepository()),
];

class _FailingCourses extends FakeCourseRepository {
  _FailingCourses() : super(courses: [lifeTestCourse]);

  @override
  Future<List<CourseLearning>> getMyCourses(MemberSession session) async =>
      throw _offline;
}

class _FailingServing extends FakeServingRepository {
  @override
  Future<List<ServingAssignment>> getAssignments(MemberSession session) async =>
      throw _offline;
}

const _offline = ApiError(
  message: 'offline',
  code: ApiError.networkRequestFailedCode,
);

/// A member whose profile still holds a group ID projection.
const _groupIdMember = MemberSession(
  accessToken: 'member-token',
  member: MemberProfile(
    id: 'member-1',
    email: 'member@example.com',
    displayName: 'Member',
    roles: [MemberRole.member],
    appLocale: 'en',
    fellowshipGroupId: '3f6c1a52-9d2e-4b7a-8c11-5e0f2a9b7d44',
    notificationSettings: MemberNotificationSettings.defaults,
  ),
);

MemberSession _memberWithGroup(String? fellowshipGroupId) => MemberSession(
  accessToken: 'member-token',
  member: MemberProfile(
    id: 'member-1',
    email: 'member@example.com',
    displayName: 'Member',
    roles: const [MemberRole.member],
    appLocale: 'en',
    fellowshipGroupId: fellowshipGroupId,
    notificationSettings: MemberNotificationSettings.defaults,
  ),
);

final _youngAdults = _group(
  'group-a',
  'Young adults',
  GroupMembershipStatus.active,
);

MinistryGroup _group(String id, String name, GroupMembershipStatus status) {
  return MinistryGroup(
    id: id,
    name: name,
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
    myMembershipStatus: status,
  );
}

CourseLearning _course(String id, CourseEnrollmentStatus? status) {
  return CourseLearning(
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
    myEnrollmentStatus: status,
    myCompletedLessonCount: 0,
    lessons: const [],
  );
}

ServingAssignment _assignment(String id, ServingAssignmentStatus status) {
  return ServingAssignment(
    id: id,
    teamName: 'Hospitality',
    roleName: 'Usher',
    title: 'Sunday usher',
    startsAt: DateTime.utc(2027, 1, 3, 16),
    endsAt: null,
    location: '',
    status: status,
    note: '',
    responseNote: '',
  );
}
