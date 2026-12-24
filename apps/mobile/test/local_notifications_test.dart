import 'dart:io';

import 'package:firebase_messaging/firebase_messaging.dart';

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/platform/local_notifications.dart';
import 'package:mbc_walkwith/features/notifications/application/notification_opener.dart';
import 'package:mbc_walkwith/features/notifications/data/push_banner_payload.dart';
import 'package:mbc_walkwith/features/notifications/data/push_notification_inbox_repository.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'local_notifications_test_support.dart';

void main() {
  test(
    'starts with the monochrome status-bar icon and the tap handler',
    () async {
      final plugin = FakeLocalNotificationsPlugin();
      final notifications = LocalNotifications(plugin: plugin);
      addTearDown(notifications.dispose);
      final taps = <String>[];
      notifications.taps.listen(taps.add);

      await notifications.initialize();
      await notifications.initialize();
      plugin.tap('/mine/reading-plans');
      plugin.tap('');
      await Future<void>.delayed(Duration.zero);

      expect(plugin.initializeCount, 1);
      expect(
        plugin.settings!.android!.defaultIcon,
        LocalNotifications.androidIcon,
      );
      expect(
        LocalNotifications.androidIcon,
        '@drawable/ic_launcher_monochrome',
      );
      expect(taps, ['/mine/reading-plans']);
      // Firebase shows background pushes with the manifest's default icon.
      expect(
        File('android/app/src/main/AndroidManifest.xml').readAsStringSync(),
        contains(
          'android:name="com.google.firebase.messaging.default_notification_icon"\n'
          '            android:resource="@drawable/ic_launcher_monochrome"',
        ),
      );
    },
  );

  test('a start that fails is not kept', () async {
    final plugin = FakeLocalNotificationsPlugin(failingInitializations: 1);
    final notifications = LocalNotifications(plugin: plugin);
    addTearDown(notifications.dispose);

    await expectLater(
      notifications.initialize(),
      throwsA(isA<PlatformException>()),
    );
    await notifications.initialize();

    expect(plugin.initializeCount, 2);
  });

  test('reads the payload of the notification that launched the App', () async {
    expect(
      await LocalNotifications(
        plugin: FakeLocalNotificationsPlugin(
          launchPayload: '/mine/reading-plans',
        ),
      ).launchPayload(),
      '/mine/reading-plans',
    );
    expect(
      await LocalNotifications(plugin: FakeLocalNotificationsPlugin())
          .launchPayload(),
      isNull,
    );
  });

  group('NotificationOpener', () {
    Future<
      ({
        NotificationOpener opener,
        FakeLocalNotificationsPlugin plugin,
        LocalAppErrorReporter reporter,
        PushNotificationInboxRepository inbox,
      })
    >
    startOpener({
      String? launchPayload,
      int failingInitializations = 0,
      bool markReadFails = false,
    }) async {
      final plugin = FakeLocalNotificationsPlugin(
        launchPayload: launchPayload,
        failingInitializations: failingInitializations,
      );
      final notifications = LocalNotifications(plugin: plugin);
      final reporter = LocalAppErrorReporter(logToConsole: false);
      SharedPreferences.setMockInitialValues({});
      final preferences = await SharedPreferences.getInstance();
      final inbox = markReadFails
          ? _MarkReadFailingInbox(preferences: preferences)
          : PushNotificationInboxRepository(preferences: preferences);
      final opener = NotificationOpener(
        notifications: notifications,
        inbox: inbox,
        reporter: reporter,
      );
      addTearDown(() {
        opener.dispose();
        notifications.dispose();
        inbox.dispose();
      });
      return (opener: opener, plugin: plugin, reporter: reporter, inbox: inbox);
    }

    test(
      'opens the screen of each tap, and home for one it may not open',
      () async {
        final (:opener, :plugin, reporter: _, inbox: _) = await startOpener();
        final routes = <String>[];

        await opener.start(routes.add);
        plugin.tap('/mine/reading-plans');
        plugin.tap('/mine/giving');
        await Future<void>.delayed(Duration.zero);
        opener.open('/sermons/sermon-1');
        opener.open(null);

        expect(routes, [
          '/mine/reading-plans',
          '/study',
          '/sermons/sermon-1',
          '/study',
        ]);
      },
    );

    test('a tap in the App opens only a screen it names, never the first '
        'tab', () async {
      final (:opener, plugin: _, reporter: _, inbox: _) = await startOpener();
      final routes = <String>[];

      // Before the start, only a screen it may open waits.
      opener.openNamed('/mine/giving');
      await opener.start(routes.add);
      expect(routes, isEmpty);

      opener.openNamed(null);
      opener.openNamed('/mine/giving');
      opener.openNamed('https://example.com/sermons/sermon-1');
      opener.openNamed('/sermons/..');
      opener.openNamed('/sermons/sermon-1');

      expect(routes, ['/sermons/sermon-1']);
    });

    test('opens the notification that launched the App once', () async {
      final (:opener, plugin: _, reporter: _, inbox: _) = await startOpener(
        launchPayload: '/mine/reading-plans',
      );
      final routes = <String>[];

      await opener.start(routes.add);
      await opener.start(routes.add);

      expect(routes, ['/mine/reading-plans']);
    });

    test('a push opened before the start waits for it', () async {
      final (:opener, plugin: _, reporter: _, inbox: _) = await startOpener();
      final routes = <String>[];

      opener.open('/sermons/sermon-1');
      await opener.start(routes.add);

      expect(routes, ['/sermons/sermon-1']);
    });

    group('a push shown while the App was open', () {
      Future<
        ({
          NotificationOpener opener,
          FakeLocalNotificationsPlugin plugin,
          PushNotificationInboxRepository inbox,
          List<PushInboxChange> changes,
        })
      >
      withKeptPush({String? launchPayload}) async {
        final (:opener, :plugin, reporter: _, :inbox) = await startOpener(
          launchPayload: launchPayload,
        );
        await inbox.saveRegistrationOwner('guest');
        await inbox.recordRemoteMessage(
          const RemoteMessage(
            messageId: 'banner-push',
            notification: RemoteNotification(
              title: 'New sermon',
              body: 'A synthetic sermon.',
            ),
            data: {'type': 'sermon_published', 'recipientAccount': 'guest'},
          ),
        );
        final changes = <PushInboxChange>[];
        final subscription = inbox.changes.listen(changes.add);
        addTearDown(subscription.cancel);
        return (opener: opener, plugin: plugin, inbox: inbox, changes: changes);
      }

      const keptBanner = (accountKey: 'guest', itemId: 'banner-push');

      test('marks the item it was kept as read and opens its screen', () async {
        final (:opener, :plugin, :inbox, :changes) = await withKeptPush();
        final routes = <String>[];
        await opener.start(routes.add);

        plugin.tap(
          const PushBannerPayload(
            route: '/sermons/sermon-1',
            kept: keptBanner,
          ).encode(),
        );
        await Future<void>.delayed(Duration.zero);

        expect(routes, ['/sermons/sermon-1']);
        expect(inbox.listItems(accountKey: 'guest').single.isRead, isTrue);
        // The inbox shows it read, and does not take it for a new push.
        expect(
          changes.single,
          isA<PushInboxUpdated>().having(
            (change) => change.accountKey,
            'accountKey',
            'guest',
          ),
        );
      });

      test('that names no screen leaves the screen as it is', () async {
        final (:opener, :plugin, :inbox, changes: _) = await withKeptPush();
        final routes = <String>[];
        await opener.start(routes.add);

        plugin.tap(const PushBannerPayload(kept: keptBanner).encode());
        plugin.tap(const PushBannerPayload(route: '/mine/giving').encode());
        await Future<void>.delayed(Duration.zero);

        expect(routes, isEmpty);
        expect(inbox.listItems(accountKey: 'guest').single.isRead, isTrue);
      });

      test('marks its item read when its tap launched the App', () async {
        final (:opener, plugin: _, :inbox, changes: _) = await withKeptPush(
          launchPayload: const PushBannerPayload(kept: keptBanner).encode(),
        );
        final routes = <String>[];

        await opener.start(routes.add);
        await Future<void>.delayed(Duration.zero);

        expect(routes, isEmpty);
        expect(inbox.listItems(accountKey: 'guest').single.isRead, isTrue);
      });
    });

    test('a banner whose item cannot be marked read is reported once and '
        'still opens its screen', () async {
      final (:opener, :plugin, :reporter, inbox: _) = await startOpener(
        markReadFails: true,
      );
      final routes = <String>[];
      await opener.start(routes.add);

      plugin.tap(
        const PushBannerPayload(
          route: '/sermons/sermon-1',
          kept: (accountKey: 'guest', itemId: 'banner-push'),
        ).encode(),
      );
      await Future<void>.delayed(Duration.zero);

      expect(routes, ['/sermons/sermon-1']);
      expect(reporter.recentReports.map((report) => report.context), [
        'marking a tapped notification read',
      ]);
    });

    test(
      'a damaged banner payload opens nothing and is reported once',
      () async {
        final (:opener, :plugin, :reporter, inbox: _) = await startOpener();
        final routes = <String>[];
        await opener.start(routes.add);

        plugin.tap('{"route":');
        await Future<void>.delayed(Duration.zero);

        expect(routes, isEmpty);
        expect(reporter.recentReports.map((report) => report.context), [
          'opening a tapped notification',
        ]);
      },
    );

    test('a failed start is reported and the next start runs again', () async {
      final (:opener, :plugin, :reporter, inbox: _) = await startOpener(
        failingInitializations: 1,
      );
      final routes = <String>[];

      await opener.start(routes.add);
      expect(
        reporter.recentReports.single.context,
        'starting local notifications',
      );

      await opener.start(routes.add);
      plugin.tap('/life');
      await Future<void>.delayed(Duration.zero);
      expect(plugin.initializeCount, 2);
      expect(routes, ['/life']);
    });
  });
}

/// Local storage that fails to write the read mark.
class _MarkReadFailingInbox extends PushNotificationInboxRepository {
  _MarkReadFailingInbox({required super.preferences});

  @override
  Future<void> markRead(String itemId, {required String accountKey}) async {
    throw StateError('The device storage could not be written.');
  }
}
