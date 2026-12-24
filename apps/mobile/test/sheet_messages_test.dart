import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/giving/data/annual_statement_export_service.dart';
import 'package:mbc_walkwith/features/giving/data/giving_repository.dart';
import 'package:mbc_walkwith/features/giving/domain/giving_record.dart';
import 'package:mbc_walkwith/features/giving/presentation/annual_statements_page.dart';
import 'package:mbc_walkwith/features/reading_plans/data/mock_reading_plan_repository.dart';
import 'package:mbc_walkwith/features/reading_plans/data/reading_plan_repository.dart';
import 'package:mbc_walkwith/features/reading_plans/domain/reading_plan.dart';
import 'package:mbc_walkwith/features/reading_plans/presentation/my_reading_plans_page.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'member_session_test_support.dart';
import 'member_switch_test_support.dart' show memberSwitchA;

/// Sheets that stay open while they tell the member something show it on the
/// sheet: the page's Scaffold is behind them. (The Life post's sheet:
/// life_sheet_messages_test.dart.)
void main() {
  testWidgets('a check-in saved offline says so on the plan sheet', (
    tester,
  ) async {
    await _pump(tester, const MyReadingPlansPage(), [
      memberSessionOverride(null),
      readingPlanRepositoryProvider.overrideWithValue(_OfflinePlans()),
    ]);
    await tester.tap(find.text('Joined plan'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Mark complete'));
    await _pumpMessage(tester);

    expect(
      _onSheet("Saved offline. It will sync when you're back online."),
      findsOneWidget,
    );
  });

  testWidgets('a failed pull says so on the plan catalog sheet', (
    tester,
  ) async {
    final plans = _OfflinePlans();
    await _pump(tester, const MyReadingPlansPage(), [
      memberSessionOverride(null),
      readingPlanRepositoryProvider.overrideWithValue(plans),
    ]);
    await tester.tap(find.byTooltip('Find plans'));
    await tester.pumpAndSettle();
    expect(find.text('Open plan'), findsOneWidget);

    plans.offline = true;
    await tester.drag(find.text('Open plan'), const Offset(0, 300));
    await tester.pump();
    await tester.pump(const Duration(seconds: 1));
    await _pumpMessage(tester);

    expect(find.text('Open plan'), findsOneWidget);
    expect(
      _onSheet("Couldn't refresh. Showing what was loaded before."),
      findsOneWidget,
    );
  });

  group('the annual statement sheet', () {
    Future<void> openStatement(WidgetTester tester) async {
      await _pump(tester, const AnnualStatementsPage(), [
        memberSessionOverride(memberSwitchA),
        givingRepositoryProvider.overrideWithValue(_Giving()),
        annualStatementExportServiceProvider.overrideWithValue(
          _FailingExport(),
        ),
      ]);
      await tester.tap(find.text('Preview CSV'));
      // The card behind the sheet keeps its progress indicator turning.
      await _pumpMessage(tester);
      expect(find.text('synthetic-csv'), findsOneWidget);
    }

    testWidgets('shows a failed share on the sheet', (tester) async {
      await openStatement(tester);
      await tester.tap(find.text('Share PDF'));
      await _pumpMessage(tester);

      expect(_inSheet(find.byType(SnackBar)).hitTestable(), findsOneWidget);
    });

    testWidgets('closes on copying and says so on the page', (tester) async {
      tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(
        SystemChannels.platform,
        (_) async => null,
      );
      await openStatement(tester);
      await tester.tap(find.text('Copy CSV'));
      await tester.pumpAndSettle();

      expect(find.byType(BottomSheet), findsNothing);
      expect(find.byType(SnackBar).hitTestable(), findsOneWidget);
    });
  });
}

Finder _inSheet(Finder finder) =>
    find.descendant(of: find.byType(BottomSheet), matching: finder);

Finder _onSheet(String message) => _inSheet(find.text(message)).hitTestable();

Future<void> _pumpMessage(WidgetTester tester) async {
  await tester.pump();
  await tester.pump();
  await tester.pump(const Duration(milliseconds: 750));
}

Future<void> _pump(
  WidgetTester tester,
  Widget page,
  List<Override> overrides,
) async {
  tester.view.physicalSize = const Size(1500, 2796);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
  SharedPreferences.setMockInitialValues({'external_user_id': 'ext-test'});
  final preferences = await SharedPreferences.getInstance();
  await tester.pumpWidget(
    ProviderScope(
      retry: (_, _) => null,
      overrides: [
        sharedPreferencesProvider.overrideWithValue(preferences),
        ...overrides,
      ],
      child: MaterialApp(
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        supportedLocales: AppLocalizations.supportedLocales,
        theme: AppTheme.build(null, Brightness.light),
        home: page,
      ),
    ),
  );
  await tester.pumpAndSettle();
}

const _noAnswer = ApiError(
  message: 'offline',
  code: ApiError.networkRequestFailedCode,
  category: ApiErrorCategory.network,
  retryable: true,
);

/// One plan joined, one not. Check-ins never get an answer; reads fail once
/// [offline].
class _OfflinePlans extends MockReadingPlanRepository {
  bool offline = false;

  T _read<T>(T value) => offline ? throw _noAnswer : value;

  @override
  Future<List<ReadingPlan>> listPublishedPlans(
    ReadingPlanIdentity identity,
  ) async =>
      _read([_plan('joined', 'Joined plan'), _plan('open', 'Open plan')]);

  @override
  Future<ReadingPlanAssignmentPage> listMyAssignments(
    ReadingPlanIdentity identity, {
    ReadingPlanAssignmentScope scope = ReadingPlanAssignmentScope.all,
    int limit = 20,
    String? cursor,
  }) async => _read(ReadingPlanAssignmentPage(items: [_assignment]));

  @override
  Future<List<ReadingPlanDay>> listPlanDays(
    String planId,
    ReadingPlanIdentity identity,
  ) async => _read([_day]);

  @override
  Future<ReadingPlanDayProgress> updateDayProgress({
    required String assignmentId,
    required String dayId,
    required ReadingPlanDayProgressStatus status,
    required ReadingPlanIdentity identity,
    String note = '',
  }) async => throw _noAnswer;
}

class _Giving implements GivingRepository {
  @override
  Future<GivingOverview> fetchMemberOverview(MemberSession session) async =>
      const GivingOverview(
        transactions: [],
        summary: GivingSummary(
          year: 2026,
          totalAmountCents: 0,
          currency: 'usd',
          transactionCount: 0,
        ),
        statements: [
          GivingStatement(
            id: 'statement-2025',
            taxYear: 2025,
            totalAmountCents: 1000,
            currency: 'usd',
            status: GivingStatementStatus.ready,
            downloadAvailable: true,
            generatedAt: null,
          ),
        ],
      );

  @override
  Future<GivingStatementExport> fetchStatementExport({
    required MemberSession session,
    required int year,
  }) async => const GivingStatementExport(
    filename: 'giving-statement-2025.csv',
    contentType: 'text/csv',
    csv: 'synthetic-csv',
    pdfBase64: 'JVBERi0=',
  );

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _FailingExport implements AnnualStatementExportService {
  @override
  Future<AnnualStatementPdfShareResult> sharePdf(
    GivingStatementExport export, {
    required String title,
    required String text,
  }) async => throw _noAnswer;

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

final _date = DateTime.utc(2026, 9);

ReadingPlan _plan(String id, String title) => ReadingPlan(
  id: id,
  title: title,
  description: '',
  status: ReadingPlanStatus.published,
  visibility: ReadingPlanVisibility.public,
  locale: 'en',
  durationDays: 7,
  createdAt: _date,
  updatedAt: _date,
);

final _assignment = ReadingPlanAssignment(
  id: 'assignment-1',
  planId: 'joined',
  planTitle: 'Joined plan',
  planDurationDays: 7,
  attemptNumber: 1,
  userType: ReadingPlanUserType.external,
  userId: 'ext-test',
  sourceType: ReadingPlanAssignmentSourceType.self,
  sourceId: null,
  status: ReadingPlanAssignmentStatus.active,
  startedAt: _date,
  completedAt: null,
  endedAt: null,
  progress: const [],
  createdAt: _date,
  updatedAt: _date,
);

final _day = ReadingPlanDay(
  id: 'day-1',
  planId: 'joined',
  dayNumber: 1,
  title: 'Day one',
  description: '',
  references: const [],
  createdAt: _date,
  updatedAt: _date,
);
