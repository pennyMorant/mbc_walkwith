import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/identity/current_identity.dart';
import 'package:mbc_walkwith/features/care/data/care_repository.dart';
import 'package:mbc_walkwith/features/care/presentation/widgets/care_request_sheet.dart';
import 'package:mbc_walkwith/features/courses/data/course_repository.dart';
import 'package:mbc_walkwith/features/courses/presentation/course_detail_page.dart';
import 'package:mbc_walkwith/features/courses/presentation/widgets/course_learning_section.dart';
import 'package:mbc_walkwith/features/groups/data/group_repository.dart';
import 'package:mbc_walkwith/features/groups/domain/ministry_group.dart';
import 'package:mbc_walkwith/features/groups/presentation/group_detail_page.dart';
import 'package:mbc_walkwith/features/groups/presentation/widgets/ministry_group_section.dart';
import 'package:mbc_walkwith/features/life/data/life_repository.dart';
import 'package:mbc_walkwith/features/life/domain/life_post.dart';
import 'package:mbc_walkwith/features/life/presentation/life_post_detail_page.dart';
import 'package:mbc_walkwith/features/newcomers/data/newcomer_repository.dart';
import 'package:mbc_walkwith/features/newcomers/presentation/widgets/newcomer_welcome_sheet.dart';
import 'package:mbc_walkwith/features/prayer/data/prayer_repository.dart';
import 'package:mbc_walkwith/features/prayer/presentation/widgets/prayer_request_sheet.dart';
import 'package:mbc_walkwith/features/serving/data/serving_repository.dart';
import 'package:mbc_walkwith/features/serving/presentation/serving_assignment_detail_page.dart';
import 'package:mbc_walkwith/features/serving/presentation/widgets/serving_assignment_section.dart';
import 'package:mbc_walkwith/features/serving/presentation/widgets/serving_availability_sheet.dart';

import 'life_test_fakes.dart';
import 'member_session_test_support.dart';

/// Life screens show a generic message for any failed action, and still
/// report the failures nobody expects (docs/sdk/errors.md).
void main() {
  late LocalAppErrorReporter reporter;

  setUp(() => reporter = LocalAppErrorReporter(logToConsole: false));

  Future<void> pump(
    WidgetTester tester,
    Widget home, [
    List<Override> overrides = const [],
  ]) async {
    // A new scope for every screen, so one screen's state never leaks into
    // the next.
    await tester.pumpWidget(const SizedBox());
    await tester.pumpWidget(
      lifeTestApp(
        overrides: [
          appErrorReporterProvider.overrideWithValue(reporter),
          memberSessionOverride(lifeTestMember),
          ...overrides,
        ],
        home: home,
      ),
    );
    await tester.pumpAndSettle();
  }

  Future<void> tapAndDismiss(WidgetTester tester, String label) async {
    await tester.ensureVisible(find.text(label));
    await tester.tap(find.text(label));
    await tester.pumpAndSettle();
    expect(find.text(_actionFailedError), findsWidgets);
    ScaffoldMessenger.maybeOf(tester.element(find.text(label)))
        ?.hideCurrentSnackBar();
    await tester.pumpAndSettle();
  }

  List<String?> contexts() => [
    for (final report in reporter.recentReports) report.context,
  ];

  testWidgets('event registration reports unexpected failures', (tester) async {
    await pump(tester, const LifePostDetailPage(postId: 'event-1'), [
      lifeRepositoryProvider.overrideWithValue(
        FakeLifeRepository(posts: [lifeEventPost()]),
      ),
    ]);
    await tester.ensureVisible(find.text('Register'));
    await tester.tap(find.text('Register'));
    await tester.pumpAndSettle();

    expect(find.text(_registrationUnconfirmed), findsOneWidget);
    expect(contexts(), ['registering for an event']);
  });

  testWidgets('event registration changes report unexpected failures', (
    tester,
  ) async {
    await pump(tester, const LifePostDetailPage(postId: 'event-1'), [
      lifeRepositoryProvider.overrideWithValue(
        FakeLifeRepository(
          posts: [lifeEventPost(myStatus: EventRegistrationStatus.confirmed)],
        ),
      ),
    ]);
    for (final label in ['Save changes', 'Cancel registration']) {
      await tester.ensureVisible(find.text(label));
      await tester.tap(find.text(label));
      await tester.pumpAndSettle();
      expect(find.text(_registrationUnconfirmed), findsOneWidget);
      ScaffoldMessenger.of(tester.element(find.text(label)))
          .hideCurrentSnackBar();
      await tester.pumpAndSettle();
    }

    expect(contexts(), [
      'updating an event registration',
      'cancelling an event registration',
    ]);
  });

  testWidgets('group detail reports unexpected apply and withdraw failures', (
    tester,
  ) async {
    await pump(tester, const GroupDetailPage(groupId: 'group-1'), [
      groupRepositoryProvider.overrideWithValue(
        FakeGroupRepository(groups: [lifeTestGroup()]),
      ),
    ]);
    await tapAndDismiss(tester, 'Apply to join');

    await pump(tester, const GroupDetailPage(groupId: 'group-1'), [
      groupRepositoryProvider.overrideWithValue(
        FakeGroupRepository(
          groups: [
            lifeTestGroup(application: GroupApplicationStatus.submitted),
          ],
        ),
      ),
    ]);
    await tapAndDismiss(tester, 'Withdraw application');

    expect(contexts(), [
      'applying to a group',
      'withdrawing a group application',
    ]);
  });

  testWidgets('course detail reports unexpected enroll failures', (
    tester,
  ) async {
    await pump(tester, const CourseDetailPage(courseId: 'course-1'), [
      courseRepositoryProvider.overrideWithValue(
        FakeCourseRepository(courses: [lifeTestCourse]),
      ),
    ]);
    await tapAndDismiss(tester, 'Enroll');

    expect(contexts(), ['enrolling in a course']);
  });

  testWidgets('serving detail reports unexpected response failures', (
    tester,
  ) async {
    await pump(
      tester,
      const ServingAssignmentDetailPage(assignmentId: 'assignment-1'),
      [
        servingRepositoryProvider.overrideWithValue(
          FakeServingRepository(assignments: [lifeTestAssignment]),
        ),
      ],
    );
    for (final label in ['Confirm', 'Request leave', 'Confirm arrival']) {
      await tapAndDismiss(tester, label);
    }

    expect(contexts(), [
      'confirming a serving assignment',
      'requesting leave from a serving assignment',
      'checking in to a serving assignment',
    ]);
  });

  testWidgets('life sections report unexpected action failures', (
    tester,
  ) async {
    await pump(
      tester,
      Scaffold(
        body: SingleChildScrollView(
          child: Column(
            children: [
              MinistryGroupSection(
                groupsAsync: AsyncData([
                  lifeTestGroup(),
                  lifeTestGroup(application: GroupApplicationStatus.submitted),
                ]),
                signedIn: true,
              ),
              const CourseLearningSection(
                coursesAsync: AsyncData([lifeTestCourse]),
                signedIn: true,
              ),
              ServingAssignmentSection(
                assignmentsAsync: AsyncData([lifeTestAssignment]),
              ),
            ],
          ),
        ),
      ),
      [
        groupRepositoryProvider.overrideWithValue(FakeGroupRepository()),
        courseRepositoryProvider.overrideWithValue(FakeCourseRepository()),
        servingRepositoryProvider.overrideWithValue(FakeServingRepository()),
      ],
    );
    for (final label in [
      'Apply to join',
      'Withdraw application',
      'Enroll',
      'Confirm',
      'Request leave',
    ]) {
      await tapAndDismiss(tester, label);
    }

    expect(contexts(), [
      'applying to a group',
      'withdrawing a group application',
      'enrolling in a course',
      'confirming a serving assignment',
      'requesting leave from a serving assignment',
    ]);
  });

  testWidgets('serving availability reports unexpected save failures', (
    tester,
  ) async {
    await pump(tester, const Scaffold(body: ServingAvailabilitySheet()), [
      servingRepositoryProvider.overrideWithValue(FakeServingRepository()),
    ]);
    await tapAndDismiss(tester, 'Save availability');

    expect(contexts(), ['adding serving availability']);
  });

  testWidgets('care, prayer and newcomer forms report unexpected failures', (
    tester,
  ) async {
    Future<void> submit(Widget sheet, List<String> fields, String label) async {
      await pump(tester, Scaffold(body: sheet), [
        careRepositoryProvider.overrideWithValue(FakeCareRepository()),
        prayerRepositoryProvider.overrideWithValue(FakePrayerRepository()),
        newcomerRepositoryProvider.overrideWithValue(FakeNewcomerRepository()),
        currentIdentityProvider.overrideWith(
          (ref) async => const CurrentIdentity(externalUserId: 'ext-1'),
        ),
      ]);
      for (final (index, text) in fields.indexed) {
        await tester.enterText(find.byType(TextField).at(index), text);
      }
      await tester.tap(find.text(label));
      await tester.pumpAndSettle();
      expect(find.text(_actionFailedError), findsOneWidget);
    }

    await submit(const CareRequestSheet(), [
      'Care title',
      'Please call.',
    ], 'Request care');
    await submit(const PrayerRequestSheet(), [
      'Prayer title',
      'Please pray.',
    ], 'Submit');
    await submit(const NewcomerWelcomeSheet(), [
      'Grace Visitor',
      'grace@example.com',
    ], 'Send to church team');

    expect(contexts(), [
      'submitting a care request',
      'submitting a prayer request',
      'submitting a newcomer welcome form',
    ]);
  });

  testWidgets('a form the request schema refused is reported once, without '
      'what the member typed', (tester) async {
    await pump(tester, const Scaffold(body: PrayerRequestSheet()), [
      prayerRepositoryProvider.overrideWithValue(
        FakePrayerRepository(writeError: _schemaRefusal),
      ),
    ]);
    await tester.enterText(find.byType(TextField).at(0), 'Pray for Grace Chen');
    await tester.enterText(find.byType(TextField).at(1), 'Surgery on Friday.');
    await tester.tap(find.text('Submit'));
    await tester.pumpAndSettle();

    expect(find.text(_formRequestInvalid), findsOneWidget);
    expect(contexts(), ['submitting a prayer request']);
    final report = reporter.recentReports.single;
    expect(report.errorType, 'RequestSchemaRejection');
    expect(report.description, contains('validation_failed'));
    expect(report.description, contains('req-42'));
    expect(report.description, contains('fields=[title]'));
    for (final typed in ['Grace', 'Chen', 'Surgery', 'Friday']) {
      expect(report.toLogString(), isNot(contains(typed)), reason: typed);
    }
  });

  testWidgets('an event registration the request schema refused is reported '
      'once', (tester) async {
    await pump(tester, const LifePostDetailPage(postId: 'event-1'), [
      lifeRepositoryProvider.overrideWithValue(
        FakeLifeRepository(
          posts: [lifeEventPost()],
          writeError: _schemaRefusal,
        ),
      ),
    ]);
    await tester.enterText(find.byType(TextField), 'Pray for Grace Chen');
    await tester.ensureVisible(find.text('Register'));
    await tester.tap(find.text('Register'));
    await tester.pumpAndSettle();

    expect(find.text(_formRequestInvalid), findsOneWidget);
    expect(contexts(), ['registering for an event']);
    expect(
      reporter.recentReports.single.toLogString(),
      isNot(contains('Grace')),
    );
  });

  testWidgets('a backend refusal is shown but not reported', (tester) async {
    await pump(tester, const Scaffold(body: CareRequestSheet()), [
      careRepositoryProvider.overrideWithValue(
        FakeCareRepository(
          writeError: const ApiError(
            message: 'Care requests are paused.',
            code: 'care_requests_paused',
          ),
        ),
      ),
    ]);
    await tester.enterText(find.byType(TextField).at(0), 'Care title');
    await tester.enterText(find.byType(TextField).at(1), 'Please call.');
    await tester.tap(find.text('Request care'));
    await tester.pumpAndSettle();

    expect(find.text('Care requests are paused.'), findsOneWidget);
    expect(reporter.recentReports, isEmpty);
  });
}

const _actionFailedError =
    'This action could not be completed. Please try again.';
const _formRequestInvalid =
    'Some details could not be accepted. Check the form and try again.';

/// `validation_failed` as `request_validation.ts` sends it: zod's flattened
/// errors, whose messages and keys can repeat what was sent.
const _schemaRefusal = ApiError(
  message: 'Request validation failed.',
  statusCode: 400,
  requestId: 'req-42',
  code: 'validation_failed',
  category: ApiErrorCategory.validationError,
  nextAction: 'review_request',
  details: {
    'formErrors': ["Unrecognized key(s) in object: 'Pray for Grace Chen'"],
    'fieldErrors': {
      'title': ['Invalid input: "Pray for Grace Chen"'],
      'Surgery on Friday.': ['Unexpected key'],
    },
  },
);

/// The fakes fail every write with an answer the App cannot read, which the
/// backend may have committed: the registration copy says it could not be
/// confirmed rather than that it failed.
const _registrationUnconfirmed =
    'Your change could not be confirmed. Check your registration for this '
    'event before trying again.';
