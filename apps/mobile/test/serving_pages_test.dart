import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/diagnostics/provider_failure_reporting.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/features/serving/data/serving_repository.dart';
import 'package:mbc_walkwith/features/serving/domain/serving_assignment.dart';
import 'package:mbc_walkwith/features/serving/domain/serving_availability.dart';
import 'package:mbc_walkwith/features/serving/domain/serving_check_in.dart';
import 'package:mbc_walkwith/features/serving/presentation/my_serving_page.dart';
import 'package:mbc_walkwith/features/serving/presentation/serving_assignment_detail_page.dart';
import 'package:mbc_walkwith/features/serving/presentation/widgets/serving_assignment_card.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

import 'life_test_fakes.dart';
import 'member_session_test_support.dart';

void main() {
  testWidgets('my serving exposes schedule and canonical availability', (
    tester,
  ) async {
    final repository = _TestServingRepository(
      availability: [
        ServingAvailability(
          id: 'availability-1',
          startsAt: DateTime(2026, 7, 19, 9),
          endsAt: DateTime(2026, 7, 19, 12),
          status: ServingAvailabilityStatus.preferred,
          note: 'Morning preferred.',
        ),
      ],
    );

    await tester.pumpWidget(
      _localizedApp(
        overrides: [
          memberSessionOverride(_memberSession),
          servingRepositoryProvider.overrideWithValue(repository),
        ],
        child: const MyServingPage(),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Sunday worship usher'), findsOneWidget);
    expect(find.text('Schedule'), findsOneWidget);
    expect(find.text('Availability'), findsOneWidget);

    await tester.tap(find.text('Availability'));
    await tester.pumpAndSettle();

    expect(find.text('Preferred time'), findsOneWidget);
    expect(find.text('Morning preferred.'), findsOneWidget);
    expect(find.text('Add availability'), findsOneWidget);

    await tester.tap(find.text('Add availability'));
    await tester.pumpAndSettle();

    expect(find.text('New availability'), findsOneWidget);
    expect(find.text('Save availability'), findsOneWidget);

    Navigator.of(tester.element(find.text('New availability'))).pop();
    await tester.pumpAndSettle();
  });

  testWidgets('serving detail submits check-in and restores canonical status', (
    tester,
  ) async {
    final repository = _TestServingRepository();
    await tester.pumpWidget(
      _localizedApp(
        overrides: [
          memberSessionOverride(_memberSession),
          servingRepositoryProvider.overrideWithValue(repository),
        ],
        child: const ServingAssignmentDetailPage(assignmentId: 'assignment-1'),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Sunday worship usher'), findsOneWidget);
    expect(find.text('Arrival has not been confirmed yet.'), findsOneWidget);

    await tester.tap(find.text('Confirm arrival'));
    await tester.pump();
    await tester.pump();
    await tester.pump();

    expect(find.text('Arrival confirmed.'), findsOneWidget);
    expect(find.text('Arrived'), findsOneWidget);
    expect(
      (await repository.getCheckIns(_memberSession)).single.status,
      ServingCheckInStatus.checkedIn,
    );
    await tester.pump(const Duration(seconds: 5));
  });

  testWidgets('serving detail shows which request it waits on', (tester) async {
    final repository = _HeldServingRepository();
    await tester.pumpWidget(
      _localizedApp(
        overrides: [
          memberSessionOverride(_memberSession),
          servingRepositoryProvider.overrideWithValue(repository),
        ],
        child: const ServingAssignmentDetailPage(assignmentId: 'assignment-1'),
      ),
    );
    await tester.pumpAndSettle();
    ServingAssignmentCardPendingAction? cardPending() => tester
        .widget<ServingAssignmentCard>(find.byType(ServingAssignmentCard))
        .pendingAction;

    await tester.tap(find.text('Confirm arrival'));
    await tester.pump();
    expect(cardPending(), ServingAssignmentCardPendingAction.external);
    repository.release.complete();
    await tester.pumpAndSettle();
    expect(cardPending(), isNull);

    repository.release = Completer<void>();
    await tester.tap(find.text('Confirm'));
    await tester.pump();
    expect(cardPending(), ServingAssignmentCardPendingAction.confirm);
    repository.release.complete();
    await tester.pumpAndSettle();
    expect(cardPending(), isNull);
    await tester.pump(const Duration(seconds: 5));
  });

  testWidgets('serving detail deep link asks guests to sign in', (
    tester,
  ) async {
    await tester.pumpWidget(
      _localizedApp(
        overrides: [memberSessionOverride(null)],
        child: const ServingAssignmentDetailPage(assignmentId: 'assignment-1'),
      ),
    );
    await tester.pumpAndSettle();

    expect(
      find.text(
        'Sign in from Mine to see member-only groups, courses, serving, and care cards.',
      ),
      findsOneWidget,
    );
    expect(find.text('Sunday worship usher'), findsNothing);
  });

  for (final (failure, firstSchedule) in [
    ('fails to load', null),
    ('lacks the assignment', <ServingAssignment>[]),
  ]) {
    testWidgets('serving detail retry reloads a schedule that $failure', (
      tester,
    ) async {
      final repository = _ScheduleServingRepository([
        firstSchedule,
        [lifeTestAssignment],
      ]);
      await tester.pumpWidget(
        lifeTestApp(
          overrides: [
            memberSessionOverride(lifeTestMember),
            servingRepositoryProvider.overrideWithValue(repository),
          ],
          home: const ServingAssignmentDetailPage(assignmentId: 'assignment-1'),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Retry'), findsOneWidget);

      await tester.tap(find.text('Retry'));
      await tester.pumpAndSettle();

      expect(repository.loads, 2);
      expect(find.text('Retry'), findsNothing);
      expect(find.text('Sunday worship usher'), findsOneWidget);
    });
  }

  testWidgets('serving detail for an assignment no longer on the schedule '
      'says so and reports no App defect', (tester) async {
    final reporter = LocalAppErrorReporter(logToConsole: false);
    await tester.pumpWidget(
      ProviderScope(
        retry: (_, _) => null,
        observers: [ProviderFailureReporter(reporter)],
        overrides: [
          memberSessionOverride(lifeTestMember),
          servingRepositoryProvider.overrideWithValue(
            _ScheduleServingRepository([<ServingAssignment>[]]),
          ),
        ],
        child: MaterialApp(
          locale: const Locale('en'),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          home: const ServingAssignmentDetailPage(assignmentId: 'assignment-1'),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(
      find.text('This assignment is no longer on your schedule'),
      findsOneWidget,
    );
    expect(find.text('Church life could not be loaded'), findsNothing);
    expect(reporter.recentReports, isEmpty);
  });
  testWidgets('a response refused because the assignment was removed '
      'reloads the schedule and says it is no longer there', (tester) async {
    final reporter = LocalAppErrorReporter(logToConsole: false);
    final repository = _ScheduleServingRepository([
      [lifeTestAssignment],
      <ServingAssignment>[],
    ], writeError: _assignmentNotFound);
    await tester.pumpWidget(
      lifeTestApp(
        overrides: [
          appErrorReporterProvider.overrideWithValue(reporter),
          memberSessionOverride(lifeTestMember),
          servingRepositoryProvider.overrideWithValue(repository),
        ],
        home: const ServingAssignmentDetailPage(assignmentId: 'assignment-1'),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.text('Confirm'));
    await tester.pumpAndSettle();

    expect(repository.loads, 2);
    expect(
      find.text('This assignment is no longer on your schedule'),
      findsOneWidget,
    );
    expect(find.text(_assignmentChanged), findsOneWidget);
    expect(find.text('Serving assignment not found.'), findsNothing);
    expect(reporter.recentReports, isEmpty);
  });

  testWidgets('a response refused because the assignment went to someone '
      'else reloads the schedule and shows the App\'s copy', (tester) async {
    final repository = _ScheduleServingRepository([
      [lifeTestAssignment],
      <ServingAssignment>[],
    ], writeError: _reassigned);
    await tester.pumpWidget(
      lifeTestApp(
        overrides: [
          memberSessionOverride(lifeTestMember),
          servingRepositoryProvider.overrideWithValue(repository),
        ],
        home: const MyServingPage(),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.text('Confirm'));
    await tester.pumpAndSettle();

    expect(repository.loads, 2);
    expect(find.text(_assignmentChanged), findsOneWidget);
    expect(
      find.text('You cannot update this serving assignment.'),
      findsNothing,
    );
    expect(find.text('Sunday worship usher'), findsNothing);
  });

  testWidgets('a check-in refused because the assignment changed reloads '
      'the schedule and check-ins', (tester) async {
    final repository = _ScheduleServingRepository([
      [lifeTestAssignment],
    ], writeError: _cannotCheckIn);
    await tester.pumpWidget(
      lifeTestApp(
        overrides: [
          memberSessionOverride(lifeTestMember),
          servingRepositoryProvider.overrideWithValue(repository),
        ],
        home: const ServingAssignmentDetailPage(assignmentId: 'assignment-1'),
      ),
    );
    await tester.pumpAndSettle();
    expect(
      (loads: repository.loads, checkIns: repository.checkInLoads),
      (loads: 1, checkIns: 1),
    );

    await tester.tap(find.text('Confirm arrival'));
    await tester.pumpAndSettle();

    expect(
      (loads: repository.loads, checkIns: repository.checkInLoads),
      (loads: 2, checkIns: 2),
    );
    expect(find.text(_assignmentChanged), findsOneWidget);
  });

  testWidgets('a response that got no answer does not reload the schedule', (
    tester,
  ) async {
    final repository = _ScheduleServingRepository(
      [
        [lifeTestAssignment],
      ],
      writeError: const ApiError(
        message: 'Network request failed',
        code: ApiError.networkRequestFailedCode,
        category: ApiErrorCategory.network,
        retryable: true,
      ),
    );
    await tester.pumpWidget(
      lifeTestApp(
        overrides: [
          memberSessionOverride(lifeTestMember),
          servingRepositoryProvider.overrideWithValue(repository),
        ],
        home: const ServingAssignmentDetailPage(assignmentId: 'assignment-1'),
      ),
    );
    await tester.pumpAndSettle();

    await tester.tap(find.text('Confirm'));
    await tester.pumpAndSettle();

    expect(repository.loads, 1);
    expect(find.text(_assignmentChanged), findsNothing);
  });
}

/// Answers each schedule load with the next entry (the last one once they
/// run out); null fails offline. Responses fail with [writeError].
class _ScheduleServingRepository extends FakeServingRepository {
  _ScheduleServingRepository(this._schedules, {super.writeError});

  final List<List<ServingAssignment>?> _schedules;
  int loads = 0;
  int checkInLoads = 0;

  @override
  Future<List<ServingAssignment>> getAssignments(MemberSession session) async {
    final schedule = _schedules[loads.clamp(0, _schedules.length - 1)];
    loads += 1;
    if (schedule == null) {
      throw const ApiError(message: 'Network request failed');
    }
    return schedule;
  }

  @override
  Future<List<ServingCheckIn>> getCheckIns(MemberSession session) {
    checkInLoads += 1;
    return super.getCheckIns(session);
  }
}

/// A refusal as `backend/src/modules/serving/serving-errors.ts` sends it.
ApiError _servingRefusal(
  int status,
  String code,
  ApiErrorCategory category,
  String message,
  String nextAction,
) => ApiError(
  message: message,
  statusCode: status,
  code: code,
  category: category,
  retryable: false,
  nextAction: nextAction,
);

final _assignmentNotFound = _servingRefusal(
  404,
  'serving_assignment_not_found',
  ApiErrorCategory.notFound,
  'Serving assignment not found.',
  'refresh',
);
final _reassigned = _servingRefusal(
  403,
  'serving_permission_denied',
  ApiErrorCategory.permissionDenied,
  'You cannot update this serving assignment.',
  'refresh',
);
final _cannotCheckIn = _servingRefusal(
  409,
  'serving_check_in_invalid',
  ApiErrorCategory.stateConflict,
  'This serving assignment cannot be checked in.',
  'refresh',
);
const _assignmentChanged =
    'This assignment has changed or was removed, so nothing was updated. '
    'Your schedule now shows the latest.';

class _TestServingRepository implements ServingRepository {
  _TestServingRepository({List<ServingAvailability>? availability})
    : _availability = availability ?? [];

  final List<ServingAvailability> _availability;
  final List<ServingCheckIn> _checkIns = [];
  ServingAssignmentStatus _assignmentStatus = ServingAssignmentStatus.scheduled;

  @override
  Future<List<ServingAssignment>> getAssignments(MemberSession session) async {
    return [_assignment()];
  }

  @override
  Future<List<ServingAvailability>> getAvailability(
    MemberSession session,
  ) async {
    return List.unmodifiable(_availability);
  }

  @override
  Future<List<ServingCheckIn>> getCheckIns(MemberSession session) async {
    return List.unmodifiable(_checkIns);
  }

  @override
  Future<ServingAssignment> confirm(
    String assignmentId,
    MemberSession session,
  ) async {
    _assignmentStatus = ServingAssignmentStatus.confirmed;
    return _assignment();
  }

  @override
  Future<ServingAssignment> requestLeave(
    String assignmentId,
    MemberSession session,
  ) async {
    _assignmentStatus = ServingAssignmentStatus.declined;
    return _assignment();
  }

  @override
  Future<ServingAvailability> createAvailability(
    ServingAvailabilityDraft draft,
    MemberSession session,
  ) async {
    final record = ServingAvailability(
      id: 'availability-${_availability.length + 1}',
      startsAt: draft.startsAt,
      endsAt: draft.endsAt,
      status: draft.status,
      note: draft.note.trim(),
    );
    _availability.add(record);
    return record;
  }

  @override
  Future<ServingCheckIn> checkIn(
    String assignmentId,
    MemberSession session, {
    String note = '',
  }) async {
    final record = ServingCheckIn(
      id: 'check-in-1',
      assignmentId: assignmentId,
      status: ServingCheckInStatus.checkedIn,
      checkedInAt: DateTime(2026, 7, 19, 8, 55),
      note: note.trim(),
    );
    _checkIns
      ..clear()
      ..add(record);
    return record;
  }

  ServingAssignment _assignment() {
    return ServingAssignment(
      id: 'assignment-1',
      teamName: 'Hospitality',
      roleName: 'Usher',
      title: 'Sunday worship usher',
      startsAt: DateTime(2026, 7, 19, 9),
      endsAt: DateTime(2026, 7, 19, 11),
      location: 'Main Sanctuary',
      status: _assignmentStatus,
      note: '',
      responseNote: '',
    );
  }
}

/// Holds each confirm and check-in until [release] completes.
class _HeldServingRepository extends _TestServingRepository {
  Completer<void> release = Completer<void>();

  @override
  Future<ServingAssignment> confirm(
    String assignmentId,
    MemberSession session,
  ) async {
    await release.future;
    return super.confirm(assignmentId, session);
  }

  @override
  Future<ServingCheckIn> checkIn(
    String assignmentId,
    MemberSession session, {
    String note = '',
  }) async {
    await release.future;
    return super.checkIn(assignmentId, session, note: note);
  }
}

Widget _localizedApp({
  required List<Override> overrides,
  required Widget child,
}) {
  return ProviderScope(
    overrides: overrides,
    child: MaterialApp(
      locale: const Locale('en'),
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
      theme: AppTheme.build(null, Brightness.light),
      home: child,
    ),
  );
}

const _memberSession = MemberSession(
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
