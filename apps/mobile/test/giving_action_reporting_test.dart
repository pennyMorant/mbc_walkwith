import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/platform/external_link_service.dart';
import 'package:mbc_walkwith/features/giving/application/giving_checkout_actions.dart';
import 'package:mbc_walkwith/features/giving/application/giving_statement_actions.dart';
import 'package:mbc_walkwith/features/giving/data/annual_statement_export_service.dart';
import 'package:mbc_walkwith/features/giving/data/giving_repository.dart';
import 'package:mbc_walkwith/features/giving/domain/giving_record.dart';
import 'package:mbc_walkwith/features/giving/presentation/widgets/giving_checkout_card.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

import 'member_session_test_support.dart';

void main() {
  test('checkout reports a failure the backend did not answer, naming only '
      'the step', () async {
    final repository = _GivingRepository();
    final reporter = LocalAppErrorReporter(logToConsole: false);
    final container = _container(repository, reporter);
    final actions = container.read(givingCheckoutActionsProvider);

    repository.checkoutError = const ApiError(
      message: 'Giving is paused.',
      statusCode: 409,
      code: 'giving_unavailable',
    );
    await expectLater(
      actions.startCheckout(fund: _fund, amountCents: 123456),
      throwsA(isA<ApiError>()),
    );
    expect(reporter.recentReports, isEmpty);

    repository.checkoutError = const FormatException(
      'checkoutUrl must be an absolute URL.',
    );
    await expectLater(
      actions.startCheckout(fund: _fund, amountCents: 123456),
      throwsA(isA<FormatException>()),
    );
    final report = reporter.recentReports.single;
    expect(report.context, 'starting giving checkout');
    for (final giving in ['1234', 'Mission', 'mission', 'Member']) {
      expect(report.description, isNot(contains(giving)));
      expect(report.context, isNot(contains(giving)));
    }
  });

  test('statement export, PDF save and PDF share report unexpected failures '
      'without the statement file path', () async {
    final repository = _GivingRepository()
      ..exportError = const FormatException('csv must be a valid string.');
    final reporter = LocalAppErrorReporter(logToConsole: false);
    final container = _container(
      repository,
      reporter,
      exportService: _FailingExportService(),
    );
    final actions = container.read(givingStatementActionsProvider);

    await expectLater(actions.fetchExport(2025), throwsFormatException);
    await expectLater(
      actions.openPdf(_export),
      throwsA(isA<FileSystemException>()),
    );
    await expectLater(
      actions.sharePdf(_export, title: 'Statement', text: 'Statement'),
      throwsA(isA<FileSystemException>()),
    );

    expect(reporter.recentReports.map((report) => report.context), [
      'exporting an annual giving statement',
      'saving an annual giving statement PDF',
      'sharing an annual giving statement PDF',
    ]);
    for (final report in reporter.recentReports.skip(1)) {
      expect(report.errorType, 'FileSystemException');
      expect(report.description, contains('No space left on device'));
      expect(report.description, isNot(contains('giving-statement')));
      expect(report.description, isNot(contains('2025')));
    }
  });

  testWidgets('a failed fund load offers a retry that loads the funds again', (
    tester,
  ) async {
    final repository = _GivingRepository()
      ..fundsError = const ApiError(
        message: 'Service unavailable',
        statusCode: 503,
        code: ApiError.unexpectedResponseCode,
      );
    await tester.pumpWidget(
      ProviderScope(
        retry: (_, _) => null,
        overrides: [
          memberSessionOverride(_memberSession),
          givingRepositoryProvider.overrideWithValue(repository),
        ],
        child: MaterialApp(
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          supportedLocales: AppLocalizations.supportedLocales,
          theme: AppTheme.build(null, Brightness.light),
          home: const Scaffold(
            body: SingleChildScrollView(child: GivingCheckoutCard()),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    final l10n = AppLocalizations.of(
      tester.element(find.byType(GivingCheckoutCard)),
    )!;
    expect(find.text(l10n.givingLoadError), findsOneWidget);
    expect(find.text('Mission'), findsNothing);

    repository.fundsError = null;
    await tester.tap(find.text(l10n.retryAction));
    await tester.pumpAndSettle();

    expect(repository.fundLoads, 2);
    expect(find.text(l10n.givingLoadError), findsNothing);
    expect(find.text('Mission'), findsOneWidget);
  });
}

ProviderContainer _container(
  GivingRepository repository,
  AppErrorReporter reporter, {
  AnnualStatementExportService? exportService,
}) {
  return ProviderContainer.test(
    overrides: [
      appErrorReporterProvider.overrideWithValue(reporter),
      memberSessionOverride(_memberSession),
      givingRepositoryProvider.overrideWithValue(repository),
      externalLinkServiceProvider.overrideWithValue(
        const ExternalLinkService(),
      ),
      if (exportService != null)
        annualStatementExportServiceProvider.overrideWithValue(exportService),
    ],
  );
}

class _GivingRepository implements GivingRepository {
  Object? checkoutError;
  Object? fundsError;
  Object? exportError;
  int fundLoads = 0;

  @override
  Future<List<GivingFund>> fetchActiveFunds(MemberSession session) async {
    fundLoads += 1;
    if (fundsError case final error?) throw error;
    return const [_fund];
  }

  @override
  Future<GivingCheckoutSession> createCheckoutSession({
    required MemberSession session,
    required int amountCents,
    required String category,
    String? fundId,
  }) async {
    throw checkoutError!;
  }

  @override
  Future<GivingOverview> fetchMemberOverview(MemberSession session) {
    throw UnimplementedError();
  }

  @override
  Future<GivingStatementExport> fetchStatementExport({
    required MemberSession session,
    required int year,
  }) async {
    throw exportError!;
  }
}

/// Writing the PDF fails, as when the device has no space left. A new
/// error per failure, as `dart:io` throws.
class _FailingExportService implements AnnualStatementExportService {
  // ignore: prefer_const_constructors
  Never _fail() => throw FileSystemException(
    'Cannot write file',
    '/synthetic/tmp/mbc-giving-statement-2025.pdf',
    OSError('No space left on device', 28),
  );

  @override
  Future<AnnualStatementPdfOpenResult> openPdf(
    GivingStatementExport export,
  ) async => _fail();

  @override
  Future<AnnualStatementPdfShareResult> sharePdf(
    GivingStatementExport export, {
    required String title,
    required String text,
  }) async => _fail();
}

const _fund = GivingFund(
  id: 'fund-mission',
  code: 'mission',
  name: 'Mission',
  description: 'Synthetic mission fund.',
  status: GivingFundStatus.active,
  targetAmountCents: null,
  sort: 1,
);

const _export = GivingStatementExport(
  filename: 'giving-statement-2025.csv',
  contentType: 'text/csv',
  csv: 'synthetic',
  pdfBase64: 'JVBERi0=',
);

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
