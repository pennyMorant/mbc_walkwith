import 'dart:io';

import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/features/notifications/data/push_local_notification_presenter.dart';

void main() {
  test('push notifications use the monochrome status-bar icon', () async {
    final plugin = _RecordingPlugin();

    await PushLocalNotificationPresenter(localNotifications: plugin)
        .initialize();

    expect(
      plugin.settings!.android!.defaultIcon,
      PushLocalNotificationPresenter.androidIcon,
    );
    expect(
      PushLocalNotificationPresenter.androidIcon,
      '@drawable/ic_launcher_monochrome',
    );
    // Firebase shows background pushes with the manifest's default icon.
    expect(
      File('android/app/src/main/AndroidManifest.xml').readAsStringSync(),
      contains(
        'android:name="com.google.firebase.messaging.default_notification_icon"\n'
        '            android:resource="@drawable/ic_launcher_monochrome"',
      ),
    );
  });
}

class _RecordingPlugin implements FlutterLocalNotificationsPlugin {
  InitializationSettings? settings;

  @override
  T? resolvePlatformSpecificImplementation<
    T extends FlutterLocalNotificationsPlatform
  >() => null;

  @override
  dynamic noSuchMethod(Invocation invocation) {
    if (invocation.memberName == #initialize) {
      settings =
          invocation.namedArguments[#settings] as InitializationSettings?;
      return Future<bool?>.value(true);
    }
    return super.noSuchMethod(invocation);
  }
}
