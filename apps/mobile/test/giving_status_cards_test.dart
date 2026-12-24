import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/features/giving/application/giving_providers.dart';
import 'package:mbc_walkwith/features/giving/data/giving_repository.dart';
import 'package:mbc_walkwith/features/giving/domain/giving_record.dart';
import 'package:mbc_walkwith/features/giving/presentation/annual_statements_page.dart';
import 'package:mbc_walkwith/features/giving/presentation/widgets/annual_statement_card.dart';
import 'package:mbc_walkwith/features/giving/presentation/widgets/annual_statement_export_sheet.dart';
import 'package:mbc_walkwith/features/giving/presentation/widgets/giving_history_cards.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/shared/widgets/app_button.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

import 'member_session_test_support.dart';

void main() {
  testWidgets('giving summary card formats cents as money', (tester) async {
    await tester.pumpWidget(
      _localizedApp(
        child: const GivingSummaryCard(
          overview: GivingOverview(
            summary: GivingSummary(
              year: 2026,
              totalAmountCents: 376300,
              transactionCount: 8,
              currency: 'USD',
            ),
            transactions: [],
            statements: [],
          ),
        ),
      ),
    );

    expect(find.textContaining('USD 3,763.00'), findsOneWidget);
    expect(find.textContaining('376300'), findsNothing);
  });

  testWidgets('giving transaction card labels every status', (tester) async {
    const labels = {
      GivingTransactionStatus.pending: 'Pending',
      GivingTransactionStatus.succeeded: 'Succeeded',
      GivingTransactionStatus.failed: 'Failed',
      GivingTransactionStatus.refunded: 'Refunded',
    };
    expect(labels.keys, unorderedEquals(GivingTransactionStatus.values));

    for (final entry in labels.entries) {
      await tester.pumpWidget(
        _localizedApp(
          child: GivingTransactionCard(
            transaction: GivingTransaction(
              id: 'giving-${entry.key.name}',
              amountCents: 1200,
              currency: 'USD',
              category: 'general',
              status: entry.key,
              givenAt: DateTime.utc(2026, 1, 4),
            ),
          ),
        ),
      );

      for (final label in labels.values) {
        expect(
          find.text(label),
          label == entry.value ? findsOneWidget : findsNothing,
          reason: '${entry.key.name} shows $label',
        );
      }
    }
  });

  testWidgets('giving transaction fallback category follows locale', (
    tester,
  ) async {
    await tester.pumpWidget(
      _localizedApp(
        locale: const Locale('zh'),
        child: GivingTransactionCard(
          transaction: GivingTransaction(
            id: 'giving-empty-category',
            amountCents: 1200,
            currency: 'USD',
            category: '',
            status: GivingTransactionStatus.succeeded,
            givenAt: DateTime.utc(2026, 1, 4),
          ),
        ),
      ),
    );

    expect(find.text('奉献'), findsOneWidget);
    expect(find.text('Giving'), findsNothing);
  });

  testWidgets('annual statement card labels failed statements explicitly', (
    tester,
  ) async {
    await tester.pumpWidget(
      _localizedApp(
        child: const AnnualStatementCard(
          statement: GivingStatement(
            id: 'statement-failed-status',
            taxYear: 2026,
            totalAmountCents: 1200,
            currency: 'USD',
            status: GivingStatementStatus.failed,
            downloadAvailable: false,
            generatedAt: null,
          ),
          isLoading: false,
          onPreview: null,
        ),
      ),
    );

    expect(find.text('Failed'), findsNWidgets(2));
    expect(find.text('Ready'), findsNothing);
  });

  testWidgets('annual statements offer preview only when backend allows it', (
    tester,
  ) async {
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          memberSessionOverride(_memberSession),
          memberGivingOverviewProvider.overrideWith(
            (ref) async => GivingOverview(
              transactions: const [],
              summary: const GivingSummary(
                year: 2026,
                totalAmountCents: 0,
                transactionCount: 0,
                currency: 'USD',
              ),
              statements: [
                _statement(
                  taxYear: 2025,
                  status: GivingStatementStatus.ready,
                  downloadAvailable: false,
                ),
                _statement(
                  taxYear: 2024,
                  status: GivingStatementStatus.sent,
                  downloadAvailable: true,
                ),
              ],
            ),
          ),
        ],
        child: MaterialApp(
          locale: const Locale('en'),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          theme: AppTheme.build(null, Brightness.light),
          home: const AnnualStatementsPage(),
        ),
      ),
    );
    await tester.pumpAndSettle();

    final preview = find.text('Preview CSV');
    expect(preview, findsOneWidget);
    expect(
      find.descendant(
        of: find.byType(AnnualStatementCard).last,
        matching: preview,
      ),
      findsOneWidget,
    );
  });

  testWidgets('annual statements preview one export at a time', (tester) async {
    final exports = _HeldStatementExports();
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          memberSessionOverride(_memberSession),
          givingRepositoryProvider.overrideWithValue(exports),
          memberGivingOverviewProvider.overrideWith(
            (ref) async => GivingOverview(
              transactions: const [],
              summary: const GivingSummary(
                year: 2026,
                totalAmountCents: 0,
                transactionCount: 0,
                currency: 'USD',
              ),
              statements: [
                for (final taxYear in [2025, 2024])
                  _statement(
                    taxYear: taxYear,
                    status: GivingStatementStatus.ready,
                    downloadAvailable: true,
                  ),
              ],
            ),
          ),
        ],
        child: MaterialApp(
          locale: const Locale('en'),
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          theme: AppTheme.build(null, Brightness.light),
          home: const AnnualStatementsPage(),
        ),
      ),
    );
    await tester.pumpAndSettle();
    Finder previewOf(int taxYear) => find.descendant(
      of: find.byWidgetPredicate(
        (widget) =>
            widget is AnnualStatementCard &&
            widget.statement.taxYear == taxYear,
      ),
      matching: find.byType(AppButton),
    );

    // Both taps land in the same frame, before the cards rebuild.
    await tester.tap(previewOf(2025));
    await tester.tap(previewOf(2024));
    await tester.pump();
    expect(exports.years, [2025]);

    // While 2025 loads, the other card offers no preview.
    expect(tester.widget<AppButton>(previewOf(2024)).onPressed, isNull);
    await tester.tap(previewOf(2024));
    await tester.pump();
    expect(exports.years, [2025]);

    exports.complete(2025);
    // The 2025 card keeps its spinner while the sheet shows.
    await tester.pump(const Duration(seconds: 1));
    expect(find.byType(AnnualStatementExportSheet), findsOneWidget);

    tester.state<NavigatorState>(find.byType(Navigator)).pop();
    await tester.pumpAndSettle();
    expect(tester.widget<AppButton>(previewOf(2024)).onPressed, isNotNull);
  });
}

GivingStatement _statement({
  required int taxYear,
  required GivingStatementStatus status,
  required bool downloadAvailable,
}) {
  return GivingStatement(
    id: 'statement-$taxYear',
    taxYear: taxYear,
    totalAmountCents: 1200,
    currency: 'USD',
    status: status,
    downloadAvailable: downloadAvailable,
    generatedAt: null,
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

Widget _localizedApp({
  required Widget child,
  Locale locale = const Locale('en'),
}) {
  return MaterialApp(
    locale: locale,
    localizationsDelegates: AppLocalizations.localizationsDelegates,
    supportedLocales: AppLocalizations.supportedLocales,
    theme: AppTheme.build(null, Brightness.light),
    home: Scaffold(body: Center(child: child)),
  );
}

/// Holds each statement export until the test completes its year.
class _HeldStatementExports implements GivingRepository {
  final years = <int>[];
  final _held = <int, Completer<GivingStatementExport>>{};

  void complete(int year) => _held[year]!.complete(
    GivingStatementExport(
      filename: 'statement-$year.csv',
      contentType: 'text/csv',
      csv: 'year,$year',
    ),
  );

  @override
  Future<GivingStatementExport> fetchStatementExport({
    required MemberSession session,
    required int year,
  }) {
    years.add(year);
    return (_held[year] = Completer<GivingStatementExport>()).future;
  }

  @override
  dynamic noSuchMethod(Invocation invocation) =>
      throw UnimplementedError(invocation.memberName.toString());
}
