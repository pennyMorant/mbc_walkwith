import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/core/platform/local_notifications.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/notifications/application/notification_inbox_provider.dart';
import 'package:mbc_walkwith/features/notifications/application/notification_opener.dart';
import 'package:mbc_walkwith/features/notifications/data/push_notification_repository.dart';
import 'package:mbc_walkwith/features/notifications/domain/notification_type.dart';
import 'package:mbc_walkwith/features/notifications/domain/push_notification_inbox_item.dart';
import 'package:mbc_walkwith/features/notifications/presentation/notification_center_page.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'life_test_fakes.dart';
import 'local_notifications_test_support.dart';
import 'member_session_test_support.dart';

/// An item tapped in the notification center opens at once and is marked
/// read in the background. The badge counts the whole backend inbox, not the
/// page of it the App loads.
void main() {
  testWidgets('a tap opens before the backend answers, then shows the item '
      'read', (tester) async {
    final app = await _start(tester);
    final answer = app.remote.mark = Completer();

    await tester.tap(find.text('Sermon 0'));
    await tester.pump();
    expect(app.routes, ['/sermons/sermon-0']);
    expect(app.remote.marked, ['item-0']);

    answer.complete();
    await tester.pumpAndSettle();
    expect(app.inbox.items.first.isRead, isTrue);
    expect(app.reporter.recentReports, isEmpty);
  });

  testWidgets('a tap opens while the inbox syncs, and the count stays the '
      'backend\'s', (tester) async {
    final app = await _start(tester);
    expect(app.inbox.unreadCount, 60);

    final sync = app.remote.list = Completer();
    unawaited(app.container.read(notificationInboxProvider.notifier).refresh());
    await tester.pump();
    expect(app.inbox.isSyncing, isTrue);
    expect(app.inbox.unreadCount, 60);

    await tester.tap(find.text('Sermon 0'));
    await tester.pump();
    await tester.pump();
    expect(app.routes, ['/sermons/sermon-0']);
    expect(app.inbox.unreadCount, 59);

    sync.completeError(_offline);
    await tester.pumpAndSettle();
    expect(app.inbox.lastError, _offline);
    expect(app.inbox.unreadCount, 59);
  });

  testWidgets('a tap whose mark fails still opens, and the failure is '
      'reported', (tester) async {
    final app = await _start(tester);
    final answer = app.remote.mark = Completer();

    await tester.tap(find.text('Sermon 0'));
    answer.completeError(const FormatException('A malformed item.'));
    await tester.pumpAndSettle();

    expect(app.routes, ['/sermons/sermon-0']);
    expect(app.inbox.items.first.isRead, isFalse);
    expect(app.reporter.recentReports, hasLength(1));
  });

  testWidgets('an item already read opens and sends nothing', (tester) async {
    final app = await _start(tester);

    await tester.tap(find.text('Sermon 1'));
    await tester.pumpAndSettle();

    expect(app.routes, ['/sermons/sermon-1']);
    expect(app.remote.marked, isEmpty);
  });
}

typedef _App = ({
  ProviderContainer container,
  _Remote remote,
  LocalAppErrorReporter reporter,
  List<String> routes,
});

extension on _App {
  NotificationInboxState get inbox => container.read(notificationInboxProvider);
}

Future<_App> _start(WidgetTester tester) async {
  SharedPreferences.setMockInitialValues({});
  final preferences = await SharedPreferences.getInstance();
  final remote = _Remote();
  final reporter = LocalAppErrorReporter(logToConsole: false);
  await tester.pumpWidget(
    lifeTestApp(
      overrides: [
        sharedPreferencesProvider.overrideWithValue(preferences),
        memberSessionOverride(lifeTestMember),
        pushNotificationRepositoryProvider.overrideWithValue(remote),
        appErrorReporterProvider.overrideWithValue(reporter),
        localNotificationsProvider.overrideWithValue(
          LocalNotifications(plugin: FakeLocalNotificationsPlugin()),
        ),
      ],
      home: const NotificationCenterPage(),
    ),
  );
  await tester.pumpAndSettle();
  final container = ProviderScope.containerOf(
    tester.element(find.byType(NotificationCenterPage)),
  );
  final routes = <String>[];
  await container.read(notificationOpenerProvider).start(routes.add);
  return (
    container: container,
    remote: remote,
    reporter: reporter,
    routes: routes,
  );
}

const _offline = ApiError(
  message: 'No connection.',
  code: ApiError.networkRequestFailedCode,
);

/// A backend inbox of 60 unread items that answers with its first two, the
/// second one read. [list] and [mark] hold the next answers when set.
class _Remote implements PushNotificationRepository {
  Completer<void>? list;
  Completer<void>? mark;
  final marked = <String>[];

  @override
  Future<MemberNotificationInboxResult> listInbox({
    required MemberSession session,
    int limit = 50,
  }) async {
    await list?.future;
    return MemberNotificationInboxResult(
      items: [
        _item(0),
        _item(1, readAt: _date),
      ],
      unreadCount: 60,
    );
  }

  @override
  Future<PushNotificationInboxItem?> markInboxItemRead({
    required MemberSession session,
    required String notificationId,
  }) async {
    marked.add(notificationId);
    await mark?.future;
    return _item(0, readAt: _date);
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

final _date = DateTime.utc(2026, 7, 14);

PushNotificationInboxItem _item(int index, {DateTime? readAt}) =>
    PushNotificationInboxItem(
      id: 'item-$index',
      type: NotificationType.sermonPublished,
      title: 'Sermon $index',
      body: 'A synthetic sermon.',
      receivedAt: _date,
      readAt: readAt,
      data: {'sermonId': 'sermon-$index'},
    );
