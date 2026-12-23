import 'dart:io';

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/platform/local_notifications.dart';
import 'package:mbc_walkwith/features/notifications/application/notification_opener.dart';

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
    ({
      NotificationOpener opener,
      FakeLocalNotificationsPlugin plugin,
      LocalAppErrorReporter reporter,
    })
    startOpener({String? launchPayload, int failingInitializations = 0}) {
      final plugin = FakeLocalNotificationsPlugin(
        launchPayload: launchPayload,
        failingInitializations: failingInitializations,
      );
      final notifications = LocalNotifications(plugin: plugin);
      final reporter = LocalAppErrorReporter(logToConsole: false);
      final opener = NotificationOpener(
        notifications: notifications,
        reporter: reporter,
      );
      addTearDown(() {
        opener.dispose();
        notifications.dispose();
      });
      return (opener: opener, plugin: plugin, reporter: reporter);
    }

    test(
      'opens the screen of each tap, and home for one it may not open',
      () async {
        final (:opener, :plugin, reporter: _) = startOpener();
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

    test('opens the notification that launched the App once', () async {
      final (:opener, plugin: _, reporter: _) = startOpener(
        launchPayload: '/mine/reading-plans',
      );
      final routes = <String>[];

      await opener.start(routes.add);
      await opener.start(routes.add);

      expect(routes, ['/mine/reading-plans']);
    });

    test('a push opened before the start waits for it', () async {
      final (:opener, plugin: _, reporter: _) = startOpener();
      final routes = <String>[];

      opener.open('/sermons/sermon-1');
      await opener.start(routes.add);

      expect(routes, ['/sermons/sermon-1']);
    });

    test('a failed start is reported and the next start runs again', () async {
      final (:opener, :plugin, :reporter) = startOpener(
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
