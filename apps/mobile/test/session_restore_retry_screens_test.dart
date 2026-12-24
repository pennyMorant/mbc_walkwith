import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/config/app_config.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/discipleship/presentation/widgets/mine_discipleship_card.dart';
import 'package:mbc_walkwith/features/giving/data/giving_repository.dart';
import 'package:mbc_walkwith/features/giving/domain/giving_record.dart';
import 'package:mbc_walkwith/features/giving/presentation/annual_statements_page.dart';
import 'package:mbc_walkwith/features/giving/presentation/giving_history_page.dart';
import 'package:mbc_walkwith/features/giving/presentation/widgets/annual_statement_card.dart';
import 'package:mbc_walkwith/features/mine/presentation/widgets/mine_reading_plan_card.dart';
import 'package:mbc_walkwith/features/notifications/presentation/notification_center_page.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:mbc_walkwith/theme/app_theme.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'member_session_test_support.dart';

/// Screens whose data waits on the member session recover from a failed
/// session restore through their own retry, which restores it again.
void main() {
  const restoreErrorTitle = 'Your sign-in could not be loaded';

  testWidgets('giving history retries a failed restore', (tester) async {
    final restore = await _pump(
      tester,
      const GivingHistoryPage(),
      restoresAs: _member,
    );
    expect(find.text(restoreErrorTitle), findsOneWidget);

    restore.failing = false;
    await tester.tap(find.text('Retry'));
    await tester.pumpAndSettle();

    expect(find.text(restoreErrorTitle), findsNothing);
    expect(find.text('Recent transactions'), findsOneWidget);
  });

  testWidgets('giving history retries a failed overview load', (tester) async {
    final giving = _FlakyGivingRepository();
    final restore = await _pump(
      tester,
      const GivingHistoryPage(),
      restoresAs: _member,
      overrides: [givingRepositoryProvider.overrideWithValue(giving)],
    );
    restore.failing = false;
    await tester.tap(find.text('Retry'));
    await tester.pumpAndSettle();
    expect(
      find.text('Giving information could not be loaded. Please try again.'),
      findsOneWidget,
    );

    giving.failing = false;
    await tester.tap(find.text('Retry'));
    await tester.pumpAndSettle();

    expect(find.text('Recent transactions'), findsOneWidget);
  });

  testWidgets('annual statements retry a failed restore', (tester) async {
    final restore = await _pump(
      tester,
      const AnnualStatementsPage(),
      restoresAs: _member,
    );
    expect(find.text(restoreErrorTitle), findsOneWidget);

    restore.failing = false;
    await tester.tap(find.text('Retry'));
    await tester.pumpAndSettle();

    expect(find.text(restoreErrorTitle), findsNothing);
    expect(find.byType(AnnualStatementCard), findsWidgets);
  });

  testWidgets('the notification center refresh retries a failed restore', (
    tester,
  ) async {
    final restore = await _pump(
      tester,
      const NotificationCenterPage(),
      restoresAs: null,
      preferences: {
        'push_notification_registration_owner': 'guest',
        'push_notification_inbox_items_v2': [
          jsonEncode({
            'id': 'guest-push',
            'type': 'sermon_published',
            'title': 'New sermon',
            'body': 'A synthetic sermon for testing.',
            'receivedAt': '2026-07-14T12:00:00.000Z',
            'data': <String, String>{},
            'accountKey': 'guest',
          }),
        ],
      },
    );
    expect(find.text('New sermon'), findsNothing);

    restore.failing = false;
    await tester.tap(find.byTooltip('Refresh notifications'));
    await tester.pumpAndSettle();

    expect(find.text('New sermon'), findsOneWidget);
  });

  testWidgets('the discipleship card retries a failed restore', (tester) async {
    final restore = await _pump(
      tester,
      const Scaffold(body: MineDiscipleshipCard()),
      restoresAs: _member,
    );
    expect(
      find.text('Could not load your discipleship journey.'),
      findsOneWidget,
    );

    restore.failing = false;
    await tester.tap(find.text('Retry'));
    await tester.pumpAndSettle();

    expect(
      find.text('Could not load your discipleship journey.'),
      findsNothing,
    );
  });

  testWidgets('the reading plan card retries a failed restore', (tester) async {
    final restore = await _pump(
      tester,
      const Scaffold(body: MineReadingPlanCard()),
      restoresAs: null,
    );
    expect(find.text('Please refresh and try again.'), findsOneWidget);

    restore.failing = false;
    await tester.tap(find.text('Retry'));
    await tester.pumpAndSettle();

    expect(find.text('Please refresh and try again.'), findsNothing);
  });
}

/// A session restore that fails until [failing] is cleared, then restores
/// [session].
class _Restore {
  _Restore(this.session);

  final MemberSession? session;
  bool failing = true;

  MemberSession? call() {
    if (failing) {
      throw const StoredSessionUnreadable('locked');
    }
    return session;
  }
}

/// Shows [screen] after a session restore that failed.
Future<_Restore> _pump(
  WidgetTester tester,
  Widget screen, {
  required MemberSession? restoresAs,
  Map<String, Object> preferences = const {},
  List<Override> overrides = const [],
}) async {
  SharedPreferences.setMockInitialValues(preferences);
  final prefs = await SharedPreferences.getInstance();
  final restore = _Restore(restoresAs);
  await tester.pumpWidget(
    ProviderScope(
      // Only the screen's retry restores again.
      retry: (_, _) => null,
      overrides: [
        appConfigProvider.overrideWithValue(
          const AppConfig(
            apiBaseUrl: 'http://localhost:3020/v1',
            useMockRemoteData: true,
          ),
        ),
        sharedPreferencesProvider.overrideWithValue(prefs),
        memberSessionOverrideWith(restore.call),
        ...overrides,
      ],
      child: MaterialApp(
        locale: const Locale('en'),
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        supportedLocales: AppLocalizations.supportedLocales,
        theme: AppTheme.build(null, Brightness.light),
        home: screen,
      ),
    ),
  );
  await tester.pumpAndSettle();
  return restore;
}

/// The mock giving data, after loads that fail until [failing] is cleared.
class _FlakyGivingRepository extends MockGivingRepository {
  bool failing = true;

  @override
  Future<GivingOverview> fetchMemberOverview(MemberSession session) {
    if (failing) {
      throw StateError('giving overview unavailable');
    }
    return super.fetchMemberOverview(session);
  }
}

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
