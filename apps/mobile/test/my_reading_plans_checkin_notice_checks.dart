part of 'my_reading_plans_page_test.dart';

const _notice =
    "A check-in saved offline couldn't be synced. Your plans now show the "
    'latest progress.';

/// Rejected check-in notices on the reading plans page.
void registerCheckinNoticeChecks() {
  for (final member in [null, _memberSession]) {
    final who = member == null ? 'a guest' : 'a member';

    testWidgets('tells $who once about a check-in dropped before the page '
        'opened', (tester) async {
      final harness = await _Harness.create(member);
      await harness.queue('d1');

      // The App-level sync runs with no screen open.
      await harness.container.read(readingPlanCheckinSyncProvider).sendQueued();
      expect(harness.queuedDays(), isEmpty);

      await harness.pumpPage(tester);

      expect(find.text(_notice), findsOneWidget);
      expect(harness.hasNotice(), isFalse);
      await _refreshAfterNoticeCloses(tester);
      expect(find.text(_notice), findsNothing);
    });

    testWidgets('tells $who once about a check-in the page dropped', (
      tester,
    ) async {
      final harness = await _Harness.create(member);
      await harness.queue('d1');

      await harness.pumpPage(tester);

      expect(harness.repository.attempts, ['d1']);
      expect(harness.queuedDays(), isEmpty);
      expect(find.text(_notice), findsOneWidget);
      await _refreshAfterNoticeCloses(tester);
      expect(find.text(_notice), findsNothing);
      expect(harness.repository.attempts, ['d1']);
    });
  }

  testWidgets('says nothing while a check-in waits for the network', (
    tester,
  ) async {
    final harness = await _Harness.create(null);
    await harness.queue('d1');
    harness.repository.error = const ApiError(
      message: 'Network request failed',
      category: ApiErrorCategory.network,
      retryable: true,
    );

    await harness.pumpPage(tester);

    expect(harness.repository.attempts, ['d1']);
    expect(harness.queuedDays(), ['d1']);
    expect(find.text(_notice), findsNothing);
  });
}

Future<void> _refreshAfterNoticeCloses(WidgetTester tester) async {
  await tester.pump(const Duration(seconds: 5));
  await tester.pumpAndSettle();
  await tester.drag(find.byType(ListView), const Offset(0, 300));
  await tester.pumpAndSettle();
}

class _Harness {
  _Harness(this.container, this.repository, this.accountKey);

  static Future<_Harness> create(MemberSession? member) async {
    SharedPreferences.setMockInitialValues({});
    final preferences = await SharedPreferences.getInstance();
    final repository = _RejectingReadingPlanRepository();
    final container = ProviderContainer.test(
      overrides: [
        memberSessionOverride(member),
        externalUserIdProvider.overrideWith((ref) async => 'ext-test'),
        sharedPreferencesProvider.overrideWithValue(preferences),
        readingPlanRepositoryProvider.overrideWithValue(repository),
        activeReadingPlanAssignmentsProvider.overrideWith(
          (ref) => loadedForCurrentMember(ref, const []),
        ),
      ],
    );
    final accountKey = await container.read(localAccountKeyProvider.future);
    expect(accountKey, localAccountKeyFor(member?.member.id));
    return _Harness(container, repository, accountKey);
  }

  final ProviderContainer container;
  final _RejectingReadingPlanRepository repository;
  final String accountKey;

  Future<void> queue(String dayId) {
    return container
        .read(readingPlanCheckinQueueProvider)
        .enqueue(accountKey: accountKey, assignmentId: 'a1', dayId: dayId);
  }

  List<String> queuedDays() => [
    for (final entry
        in container.read(readingPlanCheckinQueueProvider).pendingEntries())
      entry.dayId,
  ];

  bool hasNotice() => container.read(readingPlanCheckinRejectionNoticeProvider);

  Future<void> pumpPage(WidgetTester tester) async {
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          theme: AppTheme.build(null, Brightness.light),
          home: const MyReadingPlansPage(),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }
}

/// Rejects every check-in the way the server does for an assignment that no
/// longer exists, unless [error] says otherwise.
class _RejectingReadingPlanRepository extends MockReadingPlanRepository {
  Object error = const ApiError(
    message: 'Reading plan assignment not found.',
    statusCode: 404,
    code: 'reading_plan_assignment_not_found',
    category: ApiErrorCategory.notFound,
    retryable: false,
  );
  final List<String> attempts = [];

  @override
  Future<ReadingPlanDayProgress> updateDayProgress({
    required String assignmentId,
    required String dayId,
    required ReadingPlanDayProgressStatus status,
    required ReadingPlanIdentity identity,
    String note = '',
  }) async {
    attempts.add(dayId);
    throw error;
  }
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
