import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/notifications/application/notification_inbox_provider.dart';
import 'package:mbc_walkwith/features/notifications/application/push_notifications_controller.dart';
import 'package:mbc_walkwith/features/notifications/data/push_notification_inbox_repository.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'member_session_test_support.dart';

/// Nothing awaits the local push inbox's housekeeping when the session
/// changes, so device storage that fails there is reported, never thrown as
/// an uncaught async error.
void main() {
  test('the push controller reports a failed move of the local inbox to '
      'another account', () async {
    MemberSession? session;
    final app = await _start(session: () => session);
    app.container.read(pushNotificationsControllerProvider);
    await app.container.read(memberSessionProvider.future);

    session = _member;
    app.container.invalidate(memberSessionProvider);
    await app.container.read(memberSessionProvider.future);
    await pumpEventQueue();

    expect(app.reporter.recentReports.map((report) => report.context), [
      'switching the local push inbox to another account',
    ]);
  });

  test('the notification inbox reports failing to drop other members\' '
      'pushes', () async {
    final app = await _start(session: () => null);
    app.container.listen(notificationInboxProvider, (_, _) {});
    await pumpEventQueue();

    expect(app.reporter.recentReports.map((report) => report.context), [
      "dropping other members' pushes",
    ]);
    expect(app.container.read(notificationInboxProvider).items, isEmpty);
  });
}

Future<({ProviderContainer container, LocalAppErrorReporter reporter})> _start({
  required MemberSession? Function() session,
}) async {
  SharedPreferences.setMockInitialValues({});
  final preferences = await SharedPreferences.getInstance();
  final reporter = LocalAppErrorReporter(logToConsole: false);
  final container = ProviderContainer.test(
    overrides: [
      sharedPreferencesProvider.overrideWithValue(preferences),
      memberSessionOverrideWith(session),
      appErrorReporterProvider.overrideWithValue(reporter),
      pushNotificationInboxRepositoryProvider.overrideWithValue(
        _DropFailingInbox(preferences: preferences),
      ),
    ],
  );
  return (container: container, reporter: reporter);
}

/// Device storage that fails to drop pushes.
class _DropFailingInbox extends PushNotificationInboxRepository {
  _DropFailingInbox({required super.preferences});

  @override
  Future<void> dropOtherMembersPushes(String currentAccountKey) async {
    throw PlatformException(code: 'storage_unavailable');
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
