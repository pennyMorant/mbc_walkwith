import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/platform/external_link_service.dart';
import 'package:mbc_walkwith/features/giving/application/giving_checkout_actions.dart';
import 'package:mbc_walkwith/features/giving/application/giving_providers.dart';
import 'package:mbc_walkwith/features/giving/data/giving_repository.dart';
import 'package:mbc_walkwith/features/giving/domain/giving_record.dart';
import 'package:mbc_walkwith/features/giving/presentation/widgets/giving_checkout_card.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';

import 'member_session_test_support.dart';

void main() {
  for (final opened in [true, false]) {
    test('checkout refreshes giving history only when Stripe opened '
        '(opened: $opened)', () async {
      final repository = _FakeGivingRepository();
      final container = ProviderContainer.test(
        overrides: [
          memberSessionOverride(_memberSession),
          givingRepositoryProvider.overrideWithValue(repository),
          externalLinkServiceProvider.overrideWithValue(
            _FakeExternalLinkService(opens: opened),
          ),
        ],
      );
      container.listen(memberGivingOverviewProvider, (_, _) {});
      await container.read(memberGivingOverviewProvider.future);
      expect(repository.overviewCalls, 1);

      final result = await container
          .read(givingCheckoutActionsProvider)
          .startCheckout(
            fund: (await repository.fetchActiveFunds(_memberSession)).single,
            amountCents: 2500,
          );
      await container.read(memberGivingOverviewProvider.future);

      expect(result, opened);
      expect(repository.lastAmountCents, 2500);
      expect(repository.overviewCalls, opened ? 2 : 1);
    });
  }

  testWidgets('checkout uses backend-provided giving fund allocation', (
    tester,
  ) async {
    final repository = _FakeGivingRepository();
    final linkService = _FakeExternalLinkService();

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          memberSessionOverride(_memberSession),
          givingRepositoryProvider.overrideWithValue(repository),
          externalLinkServiceProvider.overrideWithValue(linkService),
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

    await tester.pump();
    await tester.pump();

    expect(find.text('Benevolence'), findsOneWidget);

    await tester.tap(find.text('Continue to Stripe'));
    await tester.pumpAndSettle();

    expect(repository.lastCategory, 'benevolence');
    expect(repository.lastFundId, 'fund-benevolence');
    expect(repository.lastAmountCents, 5000);
    expect(linkService.openedUrl, 'https://checkout.stripe.test/benevolence');
  });

  testWidgets('checkout rejects amounts that require silent rounding', (
    tester,
  ) async {
    final repository = _FakeGivingRepository();
    final linkService = _FakeExternalLinkService();

    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          memberSessionOverride(_memberSession),
          givingRepositoryProvider.overrideWithValue(repository),
          externalLinkServiceProvider.overrideWithValue(linkService),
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

    await tester.enterText(find.byType(TextField), '12.345');
    await tester.tap(find.text('Continue to Stripe'));
    await tester.pump();

    expect(
      find.text(
        'Enter an amount from USD 1.00 to USD 100,000.00 with no more than two decimal places.',
      ),
      findsOneWidget,
    );
    expect(repository.lastAmountCents, isNull);
    expect(linkService.openedUrl, isNull);
  });
}

class _FakeGivingRepository implements GivingRepository {
  int? lastAmountCents;
  int overviewCalls = 0;
  String? lastCategory;
  String? lastFundId;

  @override
  Future<List<GivingFund>> fetchActiveFunds(MemberSession session) async {
    return const [
      GivingFund(
        id: 'fund-benevolence',
        code: 'benevolence',
        name: 'Benevolence',
        description: 'Care fund.',
        status: GivingFundStatus.active,
        targetAmountCents: null,
        sort: 1,
      ),
    ];
  }

  @override
  Future<GivingCheckoutSession> createCheckoutSession({
    required MemberSession session,
    required int amountCents,
    required String category,
    String? fundId,
  }) async {
    lastAmountCents = amountCents;
    lastCategory = category;
    lastFundId = fundId;
    return const GivingCheckoutSession(
      checkoutSessionId: 'cs_test_benevolence',
      checkoutUrl: 'https://checkout.stripe.test/benevolence',
      transactionId: 'giving-pending-benevolence',
    );
  }

  @override
  Future<GivingOverview> fetchMemberOverview(MemberSession session) async {
    overviewCalls += 1;
    return const GivingOverview(
      transactions: [],
      summary: GivingSummary(
        year: 2026,
        totalAmountCents: 0,
        transactionCount: 0,
        currency: 'USD',
      ),
      statements: [],
    );
  }

  @override
  Future<GivingStatementExport> fetchStatementExport({
    required MemberSession session,
    required int year,
  }) async {
    return GivingStatementExport(
      filename: 'giving-statement-$year.csv',
      contentType: 'text/csv',
      csv: '',
    );
  }
}

class _FakeExternalLinkService extends ExternalLinkService {
  _FakeExternalLinkService({this.opens = true});

  final bool opens;
  String? openedUrl;

  @override
  Future<bool> openExternalUrl(String? url) async {
    openedUrl = url;
    return opens;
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
