import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/identity/current_member.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/platform/external_link_service.dart';
import 'package:mbc_walkwith/features/giving/application/giving_checkout_actions.dart';
import 'package:mbc_walkwith/features/giving/application/giving_statement_actions.dart';
import 'package:mbc_walkwith/features/giving/data/giving_repository.dart';
import 'package:mbc_walkwith/features/giving/domain/giving_record.dart';

import 'member_session_test_support.dart';

void main() {
  late Completer<MemberSession?> restore;
  late _RecordingGivingRepository repository;
  late ProviderContainer container;

  setUp(() {
    restore = Completer<MemberSession?>();
    repository = _RecordingGivingRepository();
    container = ProviderContainer.test(
      overrides: [
        memberSessionProvider.overrideWith(
          () => ControlledMemberSessionNotifier(restore.future),
        ),
        givingRepositoryProvider.overrideWithValue(repository),
        externalLinkServiceProvider.overrideWithValue(_OpeningLinkService()),
      ],
    );
  });

  ControlledMemberSessionNotifier session() =>
      container.read(memberSessionProvider.notifier)
          as ControlledMemberSessionNotifier;

  group('active giving funds', () {
    test('wait for session restore, then load for the member', () async {
      container.listen(activeGivingFundsProvider, (_, _) {});
      await _settle();
      expect(repository.fundTokens, isEmpty);

      restore.complete(_member);
      expect(
        await container.read(activeGivingFundsProvider.future),
        hasLength(1),
      );
      expect(repository.fundTokens, ['member-token']);
    });

    test('are empty for a guest without a request', () async {
      container.listen(activeGivingFundsProvider, (_, _) {});
      restore.complete(null);

      expect(await container.read(activeGivingFundsProvider.future), isEmpty);
      expect(repository.fundTokens, isEmpty);
    });

    test(
      'are not refetched for a profile edit, only for a new member',
      () async {
        container.listen(activeGivingFundsProvider, (_, _) {});
        restore.complete(_member);
        await container.read(activeGivingFundsProvider.future);

        session().adopt(_memberWithEditedProfile);
        await _settle();
        await container.read(activeGivingFundsProvider.future);
        expect(repository.fundTokens, ['member-token']);

        session().adopt(_otherMember);
        await _settle();
        await container.read(activeGivingFundsProvider.future);
        expect(repository.fundTokens, ['member-token', 'other-token']);
      },
    );

    test('still load when dropped while the session restores', () async {
      // A one-off read with no listener drops the provider while it waits,
      // as a checkout card closed mid-load does.
      final funds = container.read(activeGivingFundsProvider.future);
      await _settle();
      restore.complete(_member);

      expect(await funds, hasLength(1));
      expect(repository.fundTokens, ['member-token']);
    });

    test('are dropped once no checkout shows them', () async {
      restore.complete(_member);
      final subscription = container.listen(
        activeGivingFundsProvider,
        (_, _) {},
      );
      await container.read(activeGivingFundsProvider.future);
      subscription.close();
      await _settle();

      container.listen(activeGivingFundsProvider, (_, _) {});
      await container.read(activeGivingFundsProvider.future);
      expect(repository.fundTokens, ['member-token', 'member-token']);
    });
  });

  group('checkout', () {
    test('waits for session restore and gives as the member', () async {
      final checkout = container
          .read(givingCheckoutActionsProvider)
          .startCheckout(fund: _fund, amountCents: 2500);
      await _settle();
      expect(repository.checkoutSessions, isEmpty);

      restore.complete(_member);

      expect(await checkout, isTrue);
      expect(repository.checkoutSessions.single.accessToken, 'member-token');
    });

    test('sends the donor name from the latest profile', () async {
      // The giving page keeps the member's overview, and with it the
      // credentials adopted at sign-in, while the profile is edited.
      container.listen(memberGivingOverviewProvider, (_, _) {});
      restore.complete(_member);
      await container.read(memberGivingOverviewProvider.future);
      session().adopt(_memberWithEditedProfile);
      await _settle();

      await container
          .read(givingCheckoutActionsProvider)
          .startCheckout(fund: _fund, amountCents: 2500);

      expect(
        repository.checkoutSessions.single.member.displayName,
        'Edited Member',
      );
    });

    test('refuses a guest without a request', () async {
      restore.complete(null);

      await expectLater(
        container
            .read(givingCheckoutActionsProvider)
            .startCheckout(fund: _fund, amountCents: 2500),
        throwsA(isA<MemberSignInRequired>()),
      );
      expect(repository.checkoutSessions, isEmpty);
    });
  });

  group('annual statement export', () {
    test('waits for session restore and exports for the member', () async {
      final export = container
          .read(givingStatementActionsProvider)
          .fetchExport(2025);
      await _settle();
      expect(repository.statementTokens, isEmpty);

      restore.complete(_member);

      expect((await export).filename, 'giving-statement-2025.csv');
      expect(repository.statementTokens, ['member-token']);
    });

    test('refuses a guest without a request', () async {
      restore.complete(null);

      await expectLater(
        container.read(givingStatementActionsProvider).fetchExport(2025),
        throwsA(isA<MemberSignInRequired>()),
      );
      expect(repository.statementTokens, isEmpty);
    });
  });
}

Future<void> _settle() async {
  for (var i = 0; i < 20; i += 1) {
    await Future<void>.delayed(Duration.zero);
  }
}

class _RecordingGivingRepository implements GivingRepository {
  final fundTokens = <String>[];
  final checkoutSessions = <MemberSession>[];
  final statementTokens = <String>[];

  @override
  Future<List<GivingFund>> fetchActiveFunds(MemberSession session) async {
    fundTokens.add(session.accessToken);
    return const [_fund];
  }

  @override
  Future<GivingCheckoutSession> createCheckoutSession({
    required MemberSession session,
    required int amountCents,
    required String category,
    String? fundId,
  }) async {
    checkoutSessions.add(session);
    return const GivingCheckoutSession(
      checkoutSessionId: 'cs_test_identity',
      checkoutUrl: 'https://checkout.stripe.test/identity',
      transactionId: 'giving-pending-identity',
    );
  }

  @override
  Future<GivingOverview> fetchMemberOverview(MemberSession session) async {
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
    statementTokens.add(session.accessToken);
    return GivingStatementExport(
      filename: 'giving-statement-$year.csv',
      contentType: 'text/csv',
      csv: '',
    );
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
    roles: ['member'],
    appLocale: 'en',
    fellowshipGroupId: null,
    notificationSettings: MemberNotificationSettings.defaults,
  ),
);

const _memberWithEditedProfile = MemberSession(
  accessToken: 'member-token',
  member: MemberProfile(
    id: 'member-1',
    email: 'member@example.com',
    displayName: 'Edited Member',
    roles: ['member'],
    appLocale: 'en',
    fellowshipGroupId: null,
    notificationSettings: MemberNotificationSettings.defaults,
  ),
);

const _otherMember = MemberSession(
  accessToken: 'other-token',
  member: MemberProfile(
    id: 'member-2',
    email: 'other@example.com',
    displayName: 'Other Member',
    roles: ['member'],
    appLocale: 'en',
    fellowshipGroupId: null,
    notificationSettings: MemberNotificationSettings.defaults,
  ),
);
