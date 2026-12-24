import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_client.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/config/app_config.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/platform/local_notifications.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/notifications/application/notification_inbox_provider.dart';
import 'package:mbc_walkwith/features/notifications/application/notification_opener.dart';
import 'package:mbc_walkwith/features/notifications/data/push_banner_payload.dart';
import 'package:mbc_walkwith/features/notifications/data/push_notification_repository.dart';
import 'package:mbc_walkwith/features/notifications/domain/notification_type.dart';
import 'package:mbc_walkwith/features/notifications/domain/push_notification_inbox_item.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'local_notifications_test_support.dart';
import 'member_session_test_support.dart';

/// A tap on a member's push, from the system tray or as shown while the App
/// was open, marks the backend inbox item it names read for that member.
void main() {
  const item1 = (accountKey: 'member:member-1', itemId: 'item-1');
  const item2 = (accountKey: 'member:member-1', itemId: 'item-2');
  const reportContext = 'marking a tapped notification read on the backend';

  test('a tap marks the backend item read as the member, and the inbox shows '
      'it read without a sync', () async {
    final app = await _start(session: () => _member1);
    await _waitFor(() => _inbox(app).unreadCount == 2);

    app.opener.openPush((route: '/sermons/sermon-1', backendItem: item1));
    app.plugin.tap(
      const PushBannerPayload(route: '/life', backendItem: item2).encode(),
    );
    await _waitFor(() => _inbox(app).unreadCount == 0);

    expect(app.remote.log, [
      'list',
      'mark member-token item-1',
      'mark member-token item-2',
    ]);
    expect(_inbox(app).items.every((item) => item.isRead), isTrue);
    expect(app.routes, ['/sermons/sermon-1', '/life']);
    expect(app.reporter.recentReports, isEmpty);
  });

  test('a push sent to another account marks nothing for the member', () async {
    final app = await _start(session: () => _member1);
    await _waitFor(() => _inbox(app).unreadCount == 2);

    app.opener.openPush((
      route: '/sermons/sermon-1',
      backendItem: (accountKey: 'member:member-2', itemId: 'item-1'),
    ));
    await _settle();

    expect(app.remote.log, ['list']);
    expect(_inbox(app).unreadCount, 2);
    expect(app.routes, ['/sermons/sermon-1']);
  });

  test('a member push tapped by a guest marks nothing', () async {
    final app = await _start(session: () => null);

    app.opener.openPush((route: '/sermons/sermon-1', backendItem: item1));
    await _settle();

    expect(app.remote.log, isEmpty);
    expect(app.routes, ['/sermons/sermon-1']);
  });

  test(
    'a tap at a cold start marks the item once the session is restored',
    () async {
      final restore = Completer<MemberSession?>();
      final app = await _start(session: () => restore.future);

      app.opener.openPush((route: '/sermons/sermon-1', backendItem: item1));
      await _settle();
      expect(app.remote.log, isEmpty);
      expect(app.routes, ['/sermons/sermon-1']);

      restore.complete(_member1);
      await _waitFor(() => app.remote.log.contains('mark member-token item-1'));
      await _waitFor(() => _inbox(app).unreadCount == 1);
      expect(_read(app), ['item-1']);
    },
  );

  test('a failed mark is reported once, the tap still opens, and a mark that '
      'cannot pass is not sent again', () async {
    final app = await _start(session: () => _member1);
    await _waitFor(() => _inbox(app).unreadCount == 2);
    app.remote.markFailures.add(const FormatException('A malformed item.'));

    app.opener.openPush((route: '/sermons/sermon-1', backendItem: item1));
    await _waitFor(() => app.reporter.recentReports.isNotEmpty);
    await app.container.read(notificationInboxProvider.notifier).refresh();

    expect(app.routes, ['/sermons/sermon-1']);
    expect(app.reporter.recentReports.map((report) => report.context), [
      reportContext,
    ]);
    expect(app.remote.log, ['list', 'mark member-token item-1', 'list']);
    expect(_inbox(app).unreadCount, 2);
  });

  test('a mark that got no answer is sent again before the next inbox sync, '
      'without another report', () async {
    final app = await _start(session: () => _member1);
    await _waitFor(() => _inbox(app).unreadCount == 2);
    app.remote.markFailures.add(_offline);

    app.opener.openPush((route: '/sermons/sermon-1', backendItem: item1));
    await _settle();
    expect(_inbox(app).unreadCount, 2);

    // The next sync fails to send it again, then sends it.
    app.remote.markFailures.add(_offline);
    await app.container.read(notificationInboxProvider.notifier).refresh();
    expect(_inbox(app).unreadCount, 2);
    await app.container.read(notificationInboxProvider.notifier).refresh();

    expect(app.remote.log, [
      'list',
      'mark member-token item-1',
      'mark member-token item-1',
      'list',
      'mark member-token item-1',
      'list',
    ]);
    expect(_read(app), ['item-1']);
    expect(_inbox(app).unreadCount, 1);
    expect(app.routes, ['/sermons/sermon-1']);
    expect(app.reporter.recentReports, isEmpty);
  });

  test('an inbox read before the mark reached the backend still shows the '
      'item read', () async {
    final app = await _start(session: () => _member1);
    await _waitFor(() => _inbox(app).unreadCount == 2);
    final staleRead = app.remote.holdNextList();
    unawaited(app.container.read(notificationInboxProvider.notifier).refresh());
    await _waitFor(() => app.remote.log.length == 2);

    app.opener.openPush((route: '/sermons/sermon-1', backendItem: item1));
    // Marked, and shown read while the read is still out.
    await _waitFor(() => _read(app).contains('item-1'));
    expect(_inbox(app).isSyncing, isTrue);
    // The read started before the mark: both items unread.
    staleRead.complete();
    await _waitFor(() => !_inbox(app).isSyncing);

    expect(app.remote.log, ['list', 'list', 'mark member-token item-1']);
    expect(_read(app), ['item-1']);
    expect(_inbox(app).unreadCount, 1);
  });
}

typedef _App = ({
  ProviderContainer container,
  NotificationOpener opener,
  FakeLocalNotificationsPlugin plugin,
  _FakeRemote remote,
  LocalAppErrorReporter reporter,
  List<String> routes,
});

/// The App with the member inbox listened to, as the Mine tab badge does,
/// and the notification opener started.
Future<_App> _start({
  required FutureOr<MemberSession?> Function() session,
}) async {
  SharedPreferences.setMockInitialValues({});
  final preferences = await SharedPreferences.getInstance();
  final plugin = FakeLocalNotificationsPlugin();
  final remote = _FakeRemote();
  final reporter = LocalAppErrorReporter(logToConsole: false);
  final container = ProviderContainer.test(
    overrides: [
      sharedPreferencesProvider.overrideWithValue(preferences),
      memberSessionOverrideWith(session),
      pushNotificationRepositoryProvider.overrideWithValue(remote),
      appErrorReporterProvider.overrideWithValue(reporter),
      localNotificationsProvider.overrideWithValue(
        LocalNotifications(plugin: plugin),
      ),
    ],
  );
  container.listen(notificationInboxProvider, (_, _) {});
  final opener = container.read(notificationOpenerProvider);
  final routes = <String>[];
  await opener.start(routes.add);
  return (
    container: container,
    opener: opener,
    plugin: plugin,
    remote: remote,
    reporter: reporter,
    routes: routes,
  );
}

NotificationInboxState _inbox(_App app) =>
    app.container.read(notificationInboxProvider);

List<String> _read(_App app) => [
  for (final item in _inbox(app).items)
    if (item.isRead) item.id,
];

Future<void> _waitFor(bool Function() predicate) async {
  for (var attempt = 0; attempt < 40; attempt += 1) {
    if (predicate()) return;
    await Future<void>.delayed(Duration.zero);
  }
  fail('Condition was not reached.');
}

Future<void> _settle() async {
  for (var attempt = 0; attempt < 20; attempt += 1) {
    await Future<void>.delayed(Duration.zero);
  }
}

const _offline = ApiError(
  message: 'No connection.',
  code: ApiError.networkRequestFailedCode,
);

/// The member inbox API with two unread items, logging each call.
class _FakeRemote extends PushNotificationRepository {
  _FakeRemote() : super(apiClient: ApiClient(config: _testAppConfig));

  final log = <String>[];
  final markFailures = <Object>[];
  final _readAt = <String, DateTime>{};
  Completer<void>? _heldList;

  /// Answers the next inbox read as the backend has it now, once the test
  /// completes the returned completer.
  Completer<void> holdNextList() => _heldList = Completer<void>();

  @override
  Future<MemberNotificationInboxResult> listInbox({
    required MemberSession session,
    int limit = 50,
  }) async {
    log.add('list');
    final result = _snapshot();
    final held = _heldList;
    _heldList = null;
    await held?.future;
    return result;
  }

  @override
  Future<PushNotificationInboxItem?> markInboxItemRead({
    required MemberSession session,
    required String notificationId,
  }) async {
    log.add('mark ${session.accessToken} $notificationId');
    await Future<void>.delayed(Duration.zero);
    if (markFailures.isNotEmpty) throw markFailures.removeAt(0);
    _readAt[notificationId] ??= DateTime.utc(2026, 7, 14, 13);
    return _item(notificationId);
  }

  MemberNotificationInboxResult _snapshot() {
    final items = [_item('item-1'), _item('item-2')];
    return MemberNotificationInboxResult(
      items: items,
      unreadCount: items.where((item) => !item.isRead).length,
    );
  }

  PushNotificationInboxItem _item(String id) => PushNotificationInboxItem(
    id: id,
    type: NotificationType.sermonPublished,
    title: 'New sermon',
    body: 'A synthetic sermon.',
    receivedAt: DateTime.utc(2026, 7, 14, 12),
    readAt: _readAt[id],
    data: const {'sermonId': 'sermon-1'},
  );
}

const _member1 = MemberSession(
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

const _testAppConfig = AppConfig(
  apiBaseUrl: 'http://localhost:3020/v1',
  useMockRemoteData: true,
);
