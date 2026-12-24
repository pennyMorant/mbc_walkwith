import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/platform/external_link_service.dart';
import 'package:mbc_walkwith/features/giving/application/giving_checkout_actions.dart';
import 'package:mbc_walkwith/features/giving/application/giving_confirmation_polling.dart';
import 'package:mbc_walkwith/features/giving/application/giving_providers.dart';
import 'package:mbc_walkwith/features/giving/data/giving_repository.dart';
import 'package:mbc_walkwith/features/giving/domain/giving_checkout_return.dart';
import 'package:mbc_walkwith/features/giving/domain/giving_record.dart';

import 'member_session_test_support.dart';

// Timers run on the widget tester's fake clock.
void main() {
  late _PollingGivingRepository repository;
  late ProviderContainer container;

  setUp(() {
    repository = _PollingGivingRepository();
    container = ProviderContainer.test(
      overrides: [
        memberSessionProvider.overrideWith(
          () => ControlledMemberSessionNotifier(Future.value(_member)),
        ),
        givingRepositoryProvider.overrideWithValue(repository),
        externalLinkServiceProvider.overrideWithValue(_OpeningLinkService()),
      ],
    );
  });

  GivingCheckoutActions actions() =>
      container.read(givingCheckoutActionsProvider);

  /// Sign-out (null) or a sign-in to another account.
  void signInAs(MemberSession? next) {
    (container.read(
      memberSessionProvider.notifier,
    ) as ControlledMemberSessionNotifier).adopt(next);
  }

  testWidgets('polls the opened gift until the backend confirms it', (
    tester,
  ) async {
    await actions().startCheckout(fund: _fund, amountCents: 2500);
    expect(container.read(givingConfirmationPollingProvider), isNull);

    actions().handleCheckoutReturn(GivingCheckoutReturn.finished);
    expect(container.read(givingConfirmationPollingProvider), 'giving-new');

    await tester.pump(const Duration(seconds: 5));
    expect(repository.fetchCount, 1);

    // Another gift stays pending; only the opened one is waited for.
    repository.statuses['giving-new'] = GivingTransactionStatus.succeeded;
    await tester.pump(const Duration(seconds: 10));
    expect(repository.fetchCount, 2);
    expect(container.read(givingConfirmationPollingProvider), isNull);

    await tester.pump(const Duration(minutes: 1));
    expect(repository.fetchCount, 2);
  });

  testWidgets('stops after the bounded reads while the gift stays pending', (
    tester,
  ) async {
    await actions().startCheckout(fund: _fund, amountCents: 2500);
    actions().handleCheckoutReturn(GivingCheckoutReturn.finished);

    await tester.pump(const Duration(seconds: 30));
    expect(repository.fetchCount, givingConfirmationPollGaps.length);
    expect(container.read(givingConfirmationPollingProvider), isNull);

    await tester.pump(const Duration(minutes: 5));
    expect(repository.fetchCount, givingConfirmationPollGaps.length);
  });

  testWidgets('a canceled Checkout refreshes once and does not poll', (
    tester,
  ) async {
    container.listen(memberGivingOverviewProvider, (_, _) {});
    await container.read(memberGivingOverviewProvider.future);
    await actions().startCheckout(fund: _fund, amountCents: 2500);
    await container.read(memberGivingOverviewProvider.future);
    final fetches = repository.fetchCount;

    actions().handleCheckoutReturn(GivingCheckoutReturn.canceled);
    await container.read(memberGivingOverviewProvider.future);
    expect(repository.fetchCount, fetches + 1);

    await tester.pump(const Duration(minutes: 1));
    await container.read(memberGivingOverviewProvider.future);
    expect(repository.fetchCount, fetches + 1);
    expect(container.read(givingConfirmationPollingProvider), isNull);
  });

  testWidgets('a new Checkout stops polling for the previous gift', (
    tester,
  ) async {
    await actions().startCheckout(fund: _fund, amountCents: 2500);
    actions().handleCheckoutReturn(GivingCheckoutReturn.finished);
    await tester.pump(const Duration(seconds: 5));
    expect(repository.fetchCount, 1);

    container
        .read(givingConfirmationPollingProvider.notifier)
        .checkoutOpened('giving-next', memberId: 'member-1');
    await tester.pump(const Duration(minutes: 1));
    expect(repository.fetchCount, 1);
  });

  testWidgets('after an App restart it waits for the pending gifts of the '
      'member signed in at the first read', (tester) async {
    // Checkout was open when the App restarted, so no gift was opened.
    actions().handleCheckoutReturn(GivingCheckoutReturn.finished);

    await tester.pump(const Duration(seconds: 5));
    expect(repository.fetchedFor, ['member-1']);

    signInAs(_otherMember);
    await tester.pump(const Duration(minutes: 1));
    expect(repository.fetchedFor, ['member-1']);
  });

  testWidgets('signing out stops it at the next read', (tester) async {
    await actions().startCheckout(fund: _fund, amountCents: 2500);
    actions().handleCheckoutReturn(GivingCheckoutReturn.finished);
    await tester.pump(const Duration(seconds: 5));
    expect(repository.fetchedFor, ['member-1']);

    signInAs(null);
    await tester.pump(const Duration(seconds: 10));
    expect(container.read(givingConfirmationPollingProvider), isNull);

    await tester.pump(const Duration(minutes: 1));
    expect(repository.fetchedFor, ['member-1']);
  });

  testWidgets("a switch to another account stops it without reading that "
      "account's gifts", (tester) async {
    await actions().startCheckout(fund: _fund, amountCents: 2500);
    actions().handleCheckoutReturn(GivingCheckoutReturn.finished);
    await tester.pump(const Duration(seconds: 5));
    expect(repository.fetchedFor, ['member-1']);

    // The gift stays pending for the first member.
    signInAs(_otherMember);
    await tester.pump(const Duration(seconds: 10));
    expect(container.read(givingConfirmationPollingProvider), isNull);

    await tester.pump(const Duration(minutes: 1));
    expect(repository.fetchedFor, ['member-1']);
  });
}

class _PollingGivingRepository implements GivingRepository {
  final fetchedFor = <String>[];
  int get fetchCount => fetchedFor.length;
  final statuses = <String, GivingTransactionStatus>{
    'giving-earlier': GivingTransactionStatus.pending,
  };

  @override
  Future<GivingOverview> fetchMemberOverview(MemberSession session) async {
    fetchedFor.add(session.member.id);
    return GivingOverview(
      transactions: [
        for (final entry in statuses.entries)
          GivingTransaction(
            id: entry.key,
            amountCents: 2500,
            currency: 'USD',
            category: 'general',
            status: entry.value,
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
  Future<GivingCheckoutSession> createCheckoutSession({
    required MemberSession session,
    required int amountCents,
    required String category,
    String? fundId,
  }) async {
    statuses['giving-new'] = GivingTransactionStatus.pending;
    return const GivingCheckoutSession(
      checkoutSessionId: 'cs_test_polling',
      checkoutUrl: 'https://checkout.stripe.test/polling',
      transactionId: 'giving-new',
    );
  }

  @override
  Future<List<GivingFund>> fetchActiveFunds(MemberSession session) async =>
      const [_fund];

  @override
  Future<GivingStatementExport> fetchStatementExport({
    required MemberSession session,
    required int year,
  }) {
    throw UnimplementedError();
  }
}

class _OpeningLinkService extends ExternalLinkService {
  @override
  Future<bool> openExternalUrl(String? url) async => true;
}

const _fund = GivingFund(
  id: 'fund-general',
  code: 'general',
  name: 'General',
  description: 'Synthetic fund.',
  status: GivingFundStatus.active,
  targetAmountCents: null,
  sort: 1,
);

const _member = MemberSession(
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

const _otherMember = MemberSession(
  accessToken: 'member-token-2',
  member: MemberProfile(
    id: 'member-2',
    email: 'member2@example.com',
    displayName: 'Other Member',
    roles: [MemberRole.member],
    appLocale: 'en',
    fellowshipGroupId: null,
    notificationSettings: MemberNotificationSettings.defaults,
  ),
);
