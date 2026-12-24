import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/identity/local_account_key.dart';
import 'package:mbc_walkwith/core/identity/member_scoped_value.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/mine/presentation/widgets/mine_reading_plan_card.dart';
import 'package:mbc_walkwith/features/reading_plans/application/reading_plan_progress.dart';
import 'package:mbc_walkwith/features/reading_plans/application/reading_plan_providers.dart';
import 'package:mbc_walkwith/features/reading_plans/data/reading_plan_checkin_queue.dart';
import 'package:mbc_walkwith/features/reading_plans/domain/reading_plan.dart';
import 'package:mbc_walkwith/features/reading_plans/domain/reading_plan_session.dart';
import 'package:mbc_walkwith/features/reading_plans/presentation/widgets/reading_plan_assignment_card.dart';
import 'package:mbc_walkwith/features/reading_plans/presentation/widgets/reading_plan_day_banner.dart';
import 'package:mbc_walkwith/features/reading_plans/presentation/widgets/reading_plan_detail_sheet.dart';
import 'package:mbc_walkwith/features/study/presentation/widgets/study_top_bento.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'bible_translation_fixtures.dart';
import 'member_session_test_support.dart';

// Synthetic plan: the server has day 1 completed; day 2 waits in this
// guest's offline queue.
void main() {
  late ProviderContainer container;
  late FutureOr<MemberSession?> Function() session;
  // What the assignment lists answer on their next load.
  late List<ReadingPlanAssignment> activeItems;
  late List<ReadingPlanAssignment> historyItems;
  Object? activeFailure;
  Object? historyFailure;

  Future<void> setUpContainer({
    List<ReadingPlanAssignment>? active,
    List<ReadingPlanAssignment> history = const [],
    Future<List<ReadingPlanAssignment>>? activeLoading,
    Duration? Function(int retryCount, Object error)? retry,
  }) async {
    SharedPreferences.setMockInitialValues({});
    final preferences = await SharedPreferences.getInstance();
    session = () => null;
    activeItems = active ?? [_assignment()];
    historyItems = history;
    activeFailure = null;
    historyFailure = null;
    container = ProviderContainer.test(
      retry: retry ?? (_, _) => null,
      overrides: [
        memberSessionOverrideWith(() => session()),
        sharedPreferencesProvider.overrideWithValue(preferences),
        activeReadingPlanAssignmentsProvider.overrideWith((ref) {
          if (activeFailure case final failure?) {
            return Future.error(failure);
          }
          return (activeLoading ?? Future.value(activeItems)).then(
            (items) => MemberScoped('guest', items),
          );
        }),
        myReadingPlanAssignmentsProvider.overrideWith(
          (ref) async => MemberScoped('guest', activeItems),
        ),
        readingPlanHistoryProvider.overrideWith((ref) async {
          if (historyFailure case final failure?) {
            throw failure;
          }
          return MemberScoped(
            'guest',
            ReadingPlanAssignmentPage(items: historyItems),
          );
        }),
        readingPlanDaysProvider.overrideWith((ref, planId) async => _days),
      ],
    );
    container.listen(localAccountKeyProvider, (_, _) {});
    await container.read(localAccountKeyProvider.future);
  }

  ReadingPlanCheckinQueue queue() =>
      container.read(readingPlanCheckinQueueProvider);

  Future<void> queueDay(String dayId, {String accountKey = 'guest'}) {
    return queue().enqueue(
      accountKey: accountKey,
      assignmentId: _assignmentId,
      dayId: dayId,
    );
  }

  group('effective progress', () {
    test('adds the queued days of this assignment to the server days', () {
      final progress = effectiveAssignmentProgress(_assignment(), {
        (assignmentId: _assignmentId, dayId: 'day-1'),
        (assignmentId: _assignmentId, dayId: 'day-2'),
        (assignmentId: 'another-assignment', dayId: 'day-3'),
      });

      expect(progress.completedCount, 2);
      expect(progress.isDayCompleted('day-1'), isTrue);
      expect(progress.isDayCompleted('day-2'), isTrue);
      expect(progress.isDayCompleted('day-3'), isFalse);
      expect(progress.fraction, closeTo(2 / 7, 1e-9));
    });

    test('the queued days follow every write to the queue', () async {
      await setUpContainer();
      final key = (assignmentId: _assignmentId, dayId: 'day-2');
      expect(container.read(queuedReadingPlanDaysProvider), isEmpty);

      await queueDay('day-2');
      expect(container.read(queuedReadingPlanDaysProvider), {key});

      await queue().remove(
        accountKey: 'guest',
        assignmentId: _assignmentId,
        dayId: 'day-2',
      );
      expect(container.read(queuedReadingPlanDaysProvider), isEmpty);
    });

    test('only the account using the App sees its queued days', () async {
      await setUpContainer();
      await queueDay('day-2', accountKey: localAccountKeyFor('member-1'));
      expect(container.read(queuedReadingPlanDaysProvider), isEmpty);

      final signingIn = Completer<MemberSession?>();
      session = () => signingIn.future;
      container.invalidate(memberSessionProvider);
      container.invalidate(localAccountKeyProvider);
      await Future<void>.delayed(Duration.zero);
      // Still the guest's key, but reloading: no account's days show.
      expect(container.read(localAccountKeyProvider).isLoading, isTrue);
      await queueDay('day-3');
      expect(container.read(queuedReadingPlanDaysProvider), isEmpty);

      signingIn.complete(_memberSession);
      await container.read(localAccountKeyProvider.future);
      expect(container.read(queuedReadingPlanDaysProvider), {
        (assignmentId: _assignmentId, dayId: 'day-2'),
      });
    });
  });

  group('the Bible reader', () {
    Future<ReadingPlanDayState> dayState(String dayId) async {
      final day = (assignmentId: _assignmentId, dayId: dayId);
      container.listen(readingPlanDayStateProvider(day), (_, _) {});
      await _settled(
        container.read(activeReadingPlanAssignmentsProvider.future),
      );
      await _settled(container.read(readingPlanHistoryProvider.future));
      return container.read(readingPlanDayStateProvider(day));
    }

    test('shows a queued day completed, as the plan screens do', () async {
      await setUpContainer();
      expect(await dayState('day-2'), ReadingPlanDayState.open);

      await queueDay('day-2');
      expect(await dayState('day-2'), ReadingPlanDayState.completed);
      expect(await dayState('day-1'), ReadingPlanDayState.completed);
      expect(await dayState('day-3'), ReadingPlanDayState.open);
    });

    test('takes no check-in until the plans are loaded', () async {
      final loading = Completer<List<ReadingPlanAssignment>>();
      await setUpContainer(activeLoading: loading.future);
      final day = (assignmentId: _assignmentId, dayId: 'day-2');
      container.listen(readingPlanDayStateProvider(day), (_, _) {});

      expect(
        container.read(readingPlanDayStateProvider(day)),
        ReadingPlanDayState.unknown,
      );
    });

    test('a plan completed by its last day shows the day completed', () async {
      await setUpContainer(
        active: const [],
        history: [_assignment(status: ReadingPlanAssignmentStatus.completed)],
      );
      expect(await dayState('day-3'), ReadingPlanDayState.completed);
    });

    test('a paused plan takes no check-in', () async {
      await setUpContainer(
        active: [_assignment(status: ReadingPlanAssignmentStatus.paused)],
      );
      expect(await dayState('day-2'), ReadingPlanDayState.closed);
    });

    test('open plans that fail to load fail the day', () async {
      await setUpContainer();
      activeFailure = _loadFailure;
      expect(await dayState('day-2'), ReadingPlanDayState.failed);
    });

    test('a history that fails to load fails a day that left the open '
        'plans', () async {
      await setUpContainer(active: const []);
      historyFailure = _loadFailure;
      expect(await dayState('day-3'), ReadingPlanDayState.failed);
    });

    test('a history kept through a failed reload fails the day instead of '
        'closing it', () async {
      // The older history lacks the plan the last day just completed.
      await setUpContainer();
      expect(await dayState('day-3'), ReadingPlanDayState.open);

      activeItems = const [];
      historyFailure = _loadFailure;
      container.invalidate(activeReadingPlanAssignmentsProvider);
      container.invalidate(readingPlanHistoryProvider);
      expect(await dayState('day-3'), ReadingPlanDayState.failed);
      expect(container.read(readingPlanHistoryProvider).hasValue, isTrue);
    });

    test(
      'a load Riverpod retries after a failure still shows loading',
      () async {
        await setUpContainer(retry: (_, _) => const Duration(hours: 1));
        activeFailure = _loadFailure;
        final day = (assignmentId: _assignmentId, dayId: 'day-2');
        container.listen(readingPlanDayStateProvider(day), (_, _) {});
        await Future<void>.delayed(Duration.zero);

        final active = container.read(activeReadingPlanAssignmentsProvider);
        expect(active.isLoading && active.hasError, isTrue);
        expect(
          container.read(readingPlanDayStateProvider(day)),
          ReadingPlanDayState.unknown,
        );
      },
    );
  });

  group('the reader banner, when the plans fail to load,', () {
    Future<void> showBanner(WidgetTester tester) async {
      await tester.pumpWidget(
        _screens(
          container,
          ReadingPlanDayBanner(
            title: _plan.title,
            session: _lastDaySession,
            onBackToPlan: () {},
            onNextReference: () {},
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Reading plans failed to load'), findsOneWidget);
      expect(find.text('Complete today'), findsNothing);
    }

    testWidgets('offers a retry that loads the open plans again', (
      tester,
    ) async {
      await tester.runAsync(setUpContainer);
      activeFailure = _loadFailure;
      await showBanner(tester);

      activeFailure = null;
      await tester.tap(find.text('Retry'));
      await tester.pumpAndSettle();

      expect(find.text('Reading plans failed to load'), findsNothing);
      expect(find.text('Complete today'), findsOneWidget);
    });

    testWidgets('offers a retry that loads the history again', (tester) async {
      // The last day completed the plan and the history did not load.
      await tester.runAsync(() => setUpContainer(active: const []));
      historyFailure = _loadFailure;
      await showBanner(tester);

      historyFailure = null;
      historyItems = [
        _assignment(status: ReadingPlanAssignmentStatus.completed),
      ];
      await tester.tap(find.text('Retry'));
      await tester.pumpAndSettle();

      expect(find.text('Reading plans failed to load'), findsNothing);
      expect(find.text('Done'), findsOneWidget);
    });
  });

  testWidgets('every plan screen counts the queued day and follows the queue', (
    tester,
  ) async {
    await tester.runAsync(setUpContainer);
    await tester.runAsync(() => queueDay('day-2'));

    await tester.pumpWidget(_screens(container, const _SummaryScreens()));
    await tester.pumpAndSettle();

    // Study bento, My reading plans card and Mine card.
    expect(find.text('29%'), findsOneWidget);
    expect(find.text('2/7 completed'), findsOneWidget);
    expect(find.text('2 done'), findsOneWidget);

    await tester.runAsync(() => queueDay('day-3'));
    await tester.pump();

    expect(find.text('43%'), findsOneWidget);
    expect(find.text('3/7 completed'), findsOneWidget);
    expect(find.text('3 done'), findsOneWidget);
  });

  testWidgets('the plan detail marks a day queued while it is open', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(800, 2400);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.runAsync(setUpContainer);
    await tester.runAsync(() => queueDay('day-2'));

    await tester.pumpWidget(
      _screens(
        container,
        ReadingPlanDetailSheet(plan: _plan, onOpenSession: (_) {}),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('2/7 completed'), findsOneWidget);
    expect(find.text('Mark complete'), findsOneWidget);

    await tester.runAsync(() => queueDay('day-3'));
    await tester.pump();

    expect(find.text('3/7 completed'), findsOneWidget);
    expect(find.text('Mark complete'), findsNothing);
  });
}

Future<void> _settled(Future<Object?> load) =>
    load.then<void>((_) {}, onError: (Object _) {});

const _loadFailure = ApiError(
  message: 'Synthetic server failure',
  statusCode: 500,
  code: 'internal_error',
  category: ApiErrorCategory.internalError,
  retryable: true,
);

class _SummaryScreens extends ConsumerWidget {
  const _SummaryScreens();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final active = ref.watch(activeReadingPlanAssignmentsProvider);
    return ListView(
      children: [
        StudyTopBento(
          translation: testWebTranslation,
          progressAsync: AsyncValue.error(StateError('none'), StackTrace.empty),
          onOpenReader: (_, _, {restoreScrollOffset = false, verse}) {},
          onOpenSearch: () {},
          onOpenReadingPlans: () {},
        ),
        if (active.value case final assignments?)
          ReadingPlanAssignmentCard(
            assignment: assignments.value.single,
            onTap: () {},
          ),
        const MineReadingPlanCard(),
      ],
    );
  }
}

Widget _screens(ProviderContainer container, Widget child) {
  return UncontrolledProviderScope(
    container: container,
    child: MaterialApp(
      localizationsDelegates: AppLocalizations.localizationsDelegates,
      supportedLocales: AppLocalizations.supportedLocales,
      theme: AppTheme.build(null, Brightness.light),
      home: Scaffold(body: child),
    ),
  );
}

const _assignmentId = 'assignment-1';

final _plan = ReadingPlan(
  id: 'plan-1',
  title: 'Synthetic gospel week',
  description: 'A synthetic plan for tests.',
  status: ReadingPlanStatus.published,
  visibility: ReadingPlanVisibility.public,
  locale: 'en',
  durationDays: 7,
  createdAt: DateTime.utc(2026, 9, 1),
  updatedAt: DateTime.utc(2026, 9, 1),
);

ReadingPlanAssignment _assignment({
  ReadingPlanAssignmentStatus status = ReadingPlanAssignmentStatus.active,
}) {
  return ReadingPlanAssignment(
    id: _assignmentId,
    planId: _plan.id,
    planTitle: _plan.title,
    planDurationDays: _plan.durationDays,
    attemptNumber: 1,
    userType: ReadingPlanUserType.external,
    userId: 'ext-test',
    sourceType: ReadingPlanAssignmentSourceType.self,
    sourceId: null,
    status: status,
    startedAt: DateTime.utc(2026, 9, 1),
    completedAt: null,
    endedAt: null,
    progress: [
      ReadingPlanDayProgress(
        id: 'progress-1',
        assignmentId: _assignmentId,
        dayId: 'day-1',
        status: ReadingPlanDayProgressStatus.completed,
        note: '',
        completedAt: DateTime.utc(2026, 9, 1),
        updatedAt: DateTime.utc(2026, 9, 1),
      ),
    ],
    createdAt: DateTime.utc(2026, 9, 1),
    updatedAt: DateTime.utc(2026, 9, 1),
  );
}

final _lastDaySession = ReadingPlanSessionContext(
  planId: _plan.id,
  planTitle: _plan.title,
  assignmentId: _assignmentId,
  dayId: 'day-3',
  dayNumber: 3,
  references: _days.last.references,
);

final _days = [
  for (var number = 1; number <= 3; number += 1)
    ReadingPlanDay(
      id: 'day-$number',
      planId: _plan.id,
      dayNumber: number,
      title: 'Synthetic day $number',
      description: '',
      references: [
        ScriptureReference(
          bookId: 'JHN',
          chapter: number,
          startVerse: 1,
          endVerse: 5,
          referenceLabel: 'John $number:1-5',
        ),
      ],
      createdAt: DateTime.utc(2026, 9, 1),
      updatedAt: DateTime.utc(2026, 9, 1),
    ),
];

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
