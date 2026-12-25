import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/features/care/data/care_repository.dart';
import 'package:mbc_walkwith/features/care/domain/care_request.dart';
import 'package:mbc_walkwith/features/courses/data/course_repository.dart';
import 'package:mbc_walkwith/features/courses/domain/course_learning.dart';
import 'package:mbc_walkwith/features/groups/data/group_repository.dart';
import 'package:mbc_walkwith/features/groups/domain/group_material_assignment.dart';
import 'package:mbc_walkwith/features/groups/domain/ministry_group.dart';
import 'package:mbc_walkwith/features/life/data/life_repository.dart';
import 'package:mbc_walkwith/features/life/domain/life_post.dart';
import 'package:mbc_walkwith/features/life/domain/life_post_list_request.dart';
import 'package:mbc_walkwith/features/newcomers/data/newcomer_repository.dart';
import 'package:mbc_walkwith/features/newcomers/domain/newcomer_submission.dart';
import 'package:mbc_walkwith/features/prayer/data/prayer_repository.dart';
import 'package:mbc_walkwith/features/prayer/domain/prayer_feed.dart';
import 'package:mbc_walkwith/features/prayer/domain/prayer_request.dart';
import 'package:mbc_walkwith/features/serving/data/serving_repository.dart';
import 'package:mbc_walkwith/features/serving/domain/serving_assignment.dart';
import 'package:mbc_walkwith/features/serving/domain/serving_availability.dart';
import 'package:mbc_walkwith/features/serving/domain/serving_check_in.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

import 'member_session_test_support.dart';

// Life fakes for screen tests: reads return the fixtures below and every
// write fails with lifeWriteError unless a test passes its own error.

/// A malformed response: an unexpected failure screens must report.
const lifeWriteError = FormatException('status has an unsupported value.');

/// [error] as a fake throws it: [lifeWriteError] becomes a new error each
/// time, as a real parser throws, since the reporter counts the same error
/// object thrown twice as one failure.
Object thrownLifeError(Object error) => identical(error, lifeWriteError)
    ? FormatException(lifeWriteError.message)
    : error;

const lifeTestMember = MemberSession(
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

/// An English App around [home] with [overrides]. Failed providers are not
/// retried automatically, so a failed session restore stays failed until a
/// screen restores it again.
Widget lifeTestApp({
  required Widget home,
  List<Override> overrides = const [],
}) {
  return ProviderScope(
    retry: (_, _) => null,
    overrides: overrides,
    child: MaterialApp(
      locale: const Locale('en'),
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
      theme: AppTheme.build(null, Brightness.light),
      home: home,
    ),
  );
}

/// A stored session whose restore fails until [failing] is cleared, then
/// restores a guest.
class FlakySessionRestore {
  bool failing = true;
  int restores = 0;

  Override get override => memberSessionOverrideWith(() {
    restores += 1;
    if (failing) {
      throw StateError('secure storage could not be read');
    }
    return null;
  });
}

LifePost lifeEventPost({EventRegistrationStatus? myStatus}) {
  return LifePost(
    id: 'event-1',
    type: LifePostType.event,
    title: 'Church picnic',
    body: 'Bring a friend.',
    meta: '',
    iconName: 'event',
    startsAt: DateTime.utc(2026, 8, 1, 16),
    // Already read, so opening it sends no read receipt.
    isRead: true,
    registrationEnabled: true,
    registrationCapacity: 40,
    registrationSummary: EventRegistrationSummary(
      enabled: true,
      capacity: 40,
      registeredCount: myStatus == null ? 0 : 1,
      remainingCount: myStatus == null ? 40 : 39,
      myRegistrationStatus: myStatus,
      myPartySize: myStatus == null ? null : 1,
    ),
  );
}

MinistryGroup lifeTestGroup({GroupApplicationStatus? application}) {
  return MinistryGroup(
    id: 'group-1',
    name: 'Friday Fellowship',
    description: 'Weekly fellowship.',
    meetingTime: 'Friday 7 PM',
    location: 'Room 201',
    leaderName: 'Leader',
    visibility: VisibilityLevel.members,
    status: MinistryGroupStatus.active,
    capacity: null,
    memberCount: 8,
    myApplicationId: application == null ? null : 'application-1',
    myApplicationStatus: application,
    myMembershipStatus: null,
  );
}

const lifeTestCourse = CourseLearning(
  id: 'course-1',
  title: 'Foundations',
  description: 'Member class.',
  teacherName: 'Pastor',
  location: 'Room 101',
  scheduleText: 'Sunday',
  visibility: VisibilityLevel.members,
  status: CourseStatus.open,
  capacity: null,
  enrolledCount: 5,
  lessonCount: 4,
  myEnrollmentStatus: null,
  myCompletedLessonCount: 0,
  lessons: [],
);

final lifeTestAssignment = ServingAssignment(
  id: 'assignment-1',
  teamName: 'Hospitality',
  roleName: 'Usher',
  title: 'Sunday worship usher',
  startsAt: DateTime.utc(2026, 7, 19, 16),
  endsAt: null,
  location: 'Main Sanctuary',
  status: ServingAssignmentStatus.scheduled,
  note: '',
  responseNote: '',
);

class FakeLifeRepository extends LifeRepository {
  FakeLifeRepository({this.posts = const [], this.writeError = lifeWriteError});

  final List<LifePost> posts;
  final Object writeError;
  final checkInCodes = <String>[];

  @override
  Future<List<LifePost>> getLifePosts({
    MemberSession? session,
    LifePostListRequest request = const LifePostListRequest(),
  }) async => posts;

  @override
  Future<LifePost?> getLifePostById(
    String postId, {
    MemberSession? session,
  }) async => posts.where((post) => post.id == postId).firstOrNull;

  @override
  Future<LifePost?> getLatestBulletin({
    MemberSession? session,
    required LifePostListRequest request,
  }) async => selectLatestLifeBulletin(
    await getLifePosts(session: session, request: request),
  );

  @override
  Future<LifePost> markLifePostRead(String postId, MemberSession session) =>
      _fail();

  @override
  Future<LifePost> registerForEvent(
    String postId,
    MemberSession session, {
    required int partySize,
    String? note,
  }) => _fail();

  @override
  Future<LifePost> updateEventRegistration(
    String postId,
    MemberSession session, {
    required int partySize,
    String? note,
  }) => _fail();

  @override
  Future<LifePost> cancelEventRegistration(
    String postId,
    MemberSession session,
  ) => _fail();

  @override
  Future<LifePost> checkInEventRegistration(
    String postId,
    MemberSession session,
  ) => _fail();

  @override
  Future<LifePost> checkInEventRegistrationWithCode(
    String code,
    MemberSession session,
  ) {
    checkInCodes.add(code);
    return _fail();
  }

  Future<LifePost> _fail() async => throw thrownLifeError(writeError);
}

class FakeGroupRepository extends GroupRepository {
  FakeGroupRepository({
    this.groups = const [],
    this.myGroups = const [],
    this.writeError = lifeWriteError,
  });

  final List<MinistryGroup> groups;

  /// `/me/groups`.
  final List<MinistryGroup> myGroups;
  final Object writeError;

  @override
  Future<List<MinistryGroup>> getGroups(MemberSession? session) async => groups;

  @override
  Future<MinistryGroup> getGroup(
    String groupId,
    MemberSession? session,
  ) async => groups.firstWhere((group) => group.id == groupId);

  @override
  Future<List<MinistryGroup>> getMyGroups(MemberSession session) async =>
      myGroups;

  @override
  Future<List<GroupMaterialAssignment>> getMaterialAssignments(
    String groupId,
    MemberSession session,
  ) async => const [];

  @override
  Future<void> applyToGroup(
    String groupId,
    MemberSession session, {
    String? note,
  }) async => throw thrownLifeError(writeError);

  @override
  Future<void> withdrawApplication(
    MinistryGroup group,
    MemberSession session,
  ) async => throw thrownLifeError(writeError);
}

class FakeCourseRepository implements CourseRepository {
  FakeCourseRepository({
    this.courses = const [],
    this.myCourses = const [],
    this.writeError = lifeWriteError,
  });

  final List<CourseLearning> courses;

  /// `/me/courses`.
  final List<CourseLearning> myCourses;
  final Object writeError;

  @override
  Future<List<CourseLearning>> getCourses(MemberSession? session) async =>
      courses;

  @override
  Future<CourseLearning> getCourse(
    String courseId,
    MemberSession? session,
  ) async => courses.firstWhere((course) => course.id == courseId);

  @override
  Future<List<CourseLearning>> getMyCourses(MemberSession session) async =>
      myCourses;

  @override
  Future<void> enroll(
    String courseId,
    MemberSession session, {
    String? note,
  }) async => throw thrownLifeError(writeError);
}

class FakeServingRepository implements ServingRepository {
  FakeServingRepository({
    this.assignments = const [],
    this.writeError = lifeWriteError,
  });

  final List<ServingAssignment> assignments;
  final Object writeError;

  @override
  Future<List<ServingAssignment>> getAssignments(MemberSession session) async =>
      assignments;

  @override
  Future<List<ServingAvailability>> getAvailability(
    MemberSession session,
  ) async => const [];

  @override
  Future<List<ServingCheckIn>> getCheckIns(MemberSession session) async =>
      const [];

  @override
  Future<ServingAssignment> confirm(
    String assignmentId,
    MemberSession session,
  ) async => throw thrownLifeError(writeError);

  @override
  Future<ServingAssignment> requestLeave(
    String assignmentId,
    MemberSession session,
  ) async => throw thrownLifeError(writeError);

  @override
  Future<ServingAvailability> createAvailability(
    ServingAvailabilityDraft draft,
    MemberSession session, {
    required String clientRequestId,
  }) async => throw thrownLifeError(writeError);

  @override
  Future<ServingCheckIn> checkIn(
    String assignmentId,
    MemberSession session, {
    String note = '',
  }) async => throw thrownLifeError(writeError);
}

class FakeCareRepository implements CareRepository {
  FakeCareRepository({this.writeError = lifeWriteError});

  final Object writeError;

  @override
  Future<List<CareRequest>> fetchMine(MemberSession session) async => const [];

  @override
  Future<CareRequest> submitRequest({
    required MemberSession session,
    required String clientRequestId,
    required String title,
    required String body,
    required CarePrivacyLevel privacyLevel,
  }) async => throw thrownLifeError(writeError);
}

class FakePrayerRepository implements PrayerRepository {
  FakePrayerRepository({this.writeError = lifeWriteError});

  final Object writeError;

  @override
  Future<PrayerRequestPage> fetchPublicRequests({String? cursor}) async =>
      const PrayerRequestPage(items: [], nextCursor: null);

  @override
  Future<PrayerRequestPage> fetchSharedRequests(
    MemberSession session, {
    String? cursor,
  }) async => const PrayerRequestPage(items: [], nextCursor: null);

  @override
  Future<List<PrayerRequest>> fetchOwnRequests(MemberSession session) async =>
      const [];

  @override
  Future<PrayerRequest> submitRequest({
    required String clientRequestId,
    required String title,
    required String body,
    required PrayerVisibility visibility,
    String? submitterName,
    MemberSession? session,
  }) async => throw thrownLifeError(writeError);
}

class FakeNewcomerRepository implements NewcomerRepository {
  FakeNewcomerRepository({this.writeError = lifeWriteError});

  final Object writeError;
  int submitCount = 0;

  @override
  Future<NewcomerSubmission> submitNewcomer({
    required NewcomerIdentity identity,
    required String clientRequestId,
    required String displayName,
    required String preferredLanguage,
    String? email,
    String? phone,
    String? interest,
  }) async {
    submitCount += 1;
    throw thrownLifeError(writeError);
  }
}
