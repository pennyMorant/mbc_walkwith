import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/features/giving/application/giving_confirmation_polling.dart';
import 'package:mbc_walkwith/features/giving/data/giving_repository.dart';
import 'package:mbc_walkwith/features/giving/domain/giving_checkout_return.dart';
import 'package:mbc_walkwith/features/giving/domain/giving_record.dart';
import 'package:mbc_walkwith/features/giving/presentation/giving_history_page.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

import 'member_session_test_support.dart';

void main() {
  testWidgets('handles a checkout return when the existing route updates', (
    tester,
  ) async {
    final repository = _HistoryGivingRepository();
    var handledCount = 0;

    await tester.pumpWidget(
      _historyApp(repository: repository, checkoutReturn: null),
    );
    await tester.pumpAndSettle();
    final initialFetchCount = repository.overviewFetchCount;

    await tester.pumpWidget(
      _historyApp(
        repository: repository,
        checkoutReturn: GivingCheckoutReturn.canceled,
        onHandled: () => handledCount += 1,
      ),
    );
    await tester.pump();

    expect(find.text('Stripe checkout was canceled.'), findsOneWidget);
    expect(handledCount, 1);
    expect(repository.overviewFetchCount, greaterThan(initialFetchCount));
  });

  testWidgets('clears the route value at once and keeps polling for the gift '
      'after the giving page closes', (tester) async {
    final repository = _HistoryGivingRepository();
    final container = ProviderContainer.test(
      overrides: [
        memberSessionOverride(_memberSession),
        givingRepositoryProvider.overrideWithValue(repository),
      ],
    );
    // The member opened Checkout for this gift.
    container
        .read(givingConfirmationPollingProvider.notifier)
        .checkoutOpened('giving-pending-1', memberId: 'member-1');
    var handledCount = 0;

    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: _localizedApp(
          GivingHistoryPage(
            checkoutReturn: GivingCheckoutReturn.finished,
            onCheckoutReturnHandled: () => handledCount += 1,
          ),
        ),
      ),
    );
    await tester.pump();

    expect(
      find.text(
        'Stripe checkout finished. Your gift will appear after payment confirmation.',
      ),
      findsOneWidget,
    );
    expect(handledCount, 1);

    // The member leaves the giving page before the webhook confirms the gift.
    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: _localizedApp(const SizedBox.shrink()),
      ),
    );
    final fetchesAfterLeaving = repository.overviewFetchCount;
    await tester.pump(const Duration(seconds: 5));
    expect(repository.overviewFetchCount, fetchesAfterLeaving + 1);

    repository.status = GivingTransactionStatus.succeeded;
    await tester.pump(const Duration(seconds: 10));
    expect(repository.overviewFetchCount, fetchesAfterLeaving + 2);
    expect(container.read(givingConfirmationPollingProvider), isNull);

    await tester.pump(const Duration(seconds: 60));
    expect(repository.overviewFetchCount, fetchesAfterLeaving + 2);
  });
}

Widget _historyApp({
  required GivingRepository repository,
  required GivingCheckoutReturn? checkoutReturn,
  VoidCallback? onHandled,
}) {
  return ProviderScope(
    overrides: [
      memberSessionOverride(_memberSession),
      givingRepositoryProvider.overrideWithValue(repository),
    ],
    child: _localizedApp(
      GivingHistoryPage(
        checkoutReturn: checkoutReturn,
        onCheckoutReturnHandled: onHandled,
      ),
    ),
  );
}

Widget _localizedApp(Widget home) {
  return MaterialApp(
    localizationsDelegates: AppLocalizations.localizationsDelegates,
    supportedLocales: AppLocalizations.supportedLocales,
    theme: AppTheme.build(null, Brightness.light),
    home: home,
  );
}

class _HistoryGivingRepository implements GivingRepository {
  int overviewFetchCount = 0;
  GivingTransactionStatus status = GivingTransactionStatus.pending;

  @override
  Future<GivingOverview> fetchMemberOverview(MemberSession session) async {
    overviewFetchCount += 1;
    return GivingOverview(
      transactions: [
        GivingTransaction(
          id: 'giving-pending-1',
          amountCents: 2500,
          currency: 'USD',
          category: 'offering',
          status: status,
          givenAt: DateTime.utc(2026, 5, 10),
        ),
      ],
      summary: const GivingSummary(
        year: 2026,
        totalAmountCents: 0,
        transactionCount: 0,
        currency: 'USD',
      ),
      statements: const [],
    );
  }

  @override
  Future<List<GivingFund>> fetchActiveFunds(MemberSession session) async {
    return const [
      GivingFund(
        id: 'fund-offering',
        code: 'offering',
        name: 'General Offering',
        description: '',
        status: GivingFundStatus.active,
        targetAmountCents: null,
        sort: 0,
      ),
    ];
  }

  @override
  Future<GivingCheckoutSession> createCheckoutSession({
    required MemberSession session,
    required int amountCents,
    required String category,
    String? fundId,
  }) {
    throw UnimplementedError();
  }

  @override
  Future<GivingStatementExport> fetchStatementExport({
    required MemberSession session,
    required int year,
  }) {
    throw UnimplementedError();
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
