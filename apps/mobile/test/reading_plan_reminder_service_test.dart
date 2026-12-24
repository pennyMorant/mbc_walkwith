import 'dart:io';

import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/platform/device_time_zone.dart';
import 'package:mbc_walkwith/features/reading_plans/data/reading_plan_reminder_service.dart';
import 'package:timezone/data/latest_all.dart' as tz_data;
import 'package:timezone/timezone.dart' as tz;

void main() {
  late tz.Location losAngeles;

  setUpAll(() {
    tz_data.initializeTimeZones();
    losAngeles = tz.getLocation('America/Los_Angeles');
  });

  tz.TZDateTime la(int year, int month, int day, int hour, [int minute = 0]) {
    return tz.TZDateTime(losAngeles, year, month, day, hour, minute);
  }

  group('the next reminder time', () {
    test('is today while the chosen time is still ahead', () {
      expect(
        nextDailyReminderTime(la(2027, 1, 12, 6, 59), hour: 7, minute: 30),
        la(2027, 1, 12, 7, 30),
      );
    });

    test('is tomorrow once the chosen time has passed', () {
      expect(
        nextDailyReminderTime(la(2027, 1, 12, 21), hour: 7, minute: 30),
        la(2027, 1, 13, 7, 30),
      );
    });

    test('is tomorrow exactly at the chosen time', () {
      expect(
        nextDailyReminderTime(la(2027, 1, 12, 7, 30), hour: 7, minute: 30),
        la(2027, 1, 13, 7, 30),
      );
    });

    test('keeps the wall-clock time across daylight-saving changes', () {
      // Clocks go forward on 14 March 2027 and back on 7 November 2027 in
      // Los Angeles: the same 07:30 is a different UTC time on each side.
      final spring = nextDailyReminderTime(
        la(2027, 3, 13, 8),
        hour: 7,
        minute: 30,
      );
      expect(spring.toUtc(), DateTime.utc(2027, 3, 14, 14, 30));
      expect([spring.hour, spring.minute], [7, 30]);

      final autumn = nextDailyReminderTime(
        la(2027, 11, 6, 8),
        hour: 7,
        minute: 30,
      );
      expect(autumn.toUtc(), DateTime.utc(2027, 11, 7, 15, 30));
      expect([autumn.hour, autumn.minute], [7, 30]);
    });

    test('passes over a day whose clock skips the chosen time', () {
      // 02:30 does not exist on 14 March 2027 in Los Angeles; scheduling
      // that day would hand the plugin 03:30 to repeat.
      expect(
        nextDailyReminderTime(la(2027, 3, 13, 3), hour: 2, minute: 30),
        la(2027, 3, 15, 2, 30),
      );
    });

    test('on the device clock: today while ahead, otherwise tomorrow', () {
      final morning = DateTime(2027, 1, 12, 6, 59);
      expect(
        nextLocalDailyReminderTime(morning, hour: 7, minute: 30),
        DateTime(2027, 1, 12, 7, 30),
      );
      expect(
        nextLocalDailyReminderTime(
          DateTime(2027, 1, 12, 7, 30),
          hour: 7,
          minute: 30,
        ),
        DateTime(2027, 1, 13, 7, 30),
      );
    });
  });

  group('scheduling', () {
    test('repeats daily at the chosen time in the device zone', () async {
      final plugin = _RecordingPlugin();
      final scheduler = LocalNotificationsReadingPlanReminderScheduler(
        timeZone: _FixedTimeZone(losAngeles),
        plugin: plugin,
        clock: () => DateTime.utc(2027, 3, 13, 16), // 08:00 in Los Angeles
      );

      await scheduler.scheduleDaily(
        hour: 7,
        minute: 30,
        title: 'Reminder',
        body: 'Read today',
        payload: '/mine/reading-plans',
      );

      final call = plugin.scheduled.single;
      expect(
        call.id,
        LocalNotificationsReadingPlanReminderScheduler.notificationId,
      );
      expect(call.scheduledDate.location.name, 'America/Los_Angeles');
      expect(call.scheduledDate, la(2027, 3, 14, 7, 30));
      expect(call.matchDateTimeComponents, DateTimeComponents.time);
      expect(
        call.androidScheduleMode,
        AndroidScheduleMode.inexactAllowWhileIdle,
      );
      expect(
        [call.title, call.body, call.payload],
        ['Reminder', 'Read today', '/mine/reading-plans'],
      );
      final android = call.notificationDetails.android!;
      expect(
        android.channelId,
        LocalNotificationsReadingPlanReminderScheduler.channelId,
      );
      expect(
        android.icon,
        LocalNotificationsReadingPlanReminderScheduler.androidIcon,
      );
      // Initializing the shared plugin here would replace the push tap handler.
      expect(plugin.otherCalls, isEmpty);
    });

    test(
      'an unknown device zone still fires at the device clock time',
      () async {
        final plugin = _RecordingPlugin();
        final scheduler = LocalNotificationsReadingPlanReminderScheduler(
          timeZone: _FixedTimeZone(null),
          plugin: plugin,
          clock: () => DateTime(2027, 1, 12, 21),
        );

        await scheduler.scheduleDaily(
          hour: 7,
          minute: 30,
          title: 'Reminder',
          body: 'Read today',
          payload: '/mine/reading-plans',
        );

        final call = plugin.scheduled.single;
        expect(call.scheduledDate.location, tz.UTC);
        expect(
          DateTime.fromMillisecondsSinceEpoch(
            call.scheduledDate.millisecondsSinceEpoch,
          ),
          DateTime(2027, 1, 13, 7, 30),
        );
        expect(call.matchDateTimeComponents, DateTimeComponents.time);
      },
    );

    test('the status-bar icon is a monochrome drawable kept in release '
        'builds', () {
      const icon = LocalNotificationsReadingPlanReminderScheduler.androidIcon;
      expect(icon, startsWith('@drawable/'));
      final name = icon.substring('@drawable/'.length);
      const res = 'android/app/src/main/res';
      for (final density in ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) {
        expect(
          File('$res/drawable-$density/$name.png').existsSync(),
          isTrue,
          reason: 'drawable-$density/$name.png',
        );
      }
      expect(
        File('$res/raw/keep.xml').readAsStringSync(),
        contains('@drawable/$name'),
      );
    });

    test('cancelling removes the same notification', () async {
      final plugin = _RecordingPlugin();
      final scheduler = LocalNotificationsReadingPlanReminderScheduler(
        timeZone: _FixedTimeZone(losAngeles),
        plugin: plugin,
      );

      await scheduler.cancel();

      expect(plugin.cancelled, [
        LocalNotificationsReadingPlanReminderScheduler.notificationId,
      ]);
      expect(plugin.otherCalls, isEmpty);
    });
  });
}

class _FixedTimeZone implements DeviceTimeZone {
  _FixedTimeZone(this.location);

  final tz.Location? location;

  @override
  Future<tz.Location?> current() async => location;
}

typedef _ScheduledCall = ({
  int id,
  String? title,
  String? body,
  String? payload,
  tz.TZDateTime scheduledDate,
  NotificationDetails notificationDetails,
  AndroidScheduleMode androidScheduleMode,
  DateTimeComponents? matchDateTimeComponents,
});

/// Records the plugin calls the scheduler makes. Any call it does not
/// expect, such as initialize, lands in [otherCalls].
class _RecordingPlugin implements FlutterLocalNotificationsPlugin {
  final scheduled = <_ScheduledCall>[];
  final cancelled = <int>[];
  final otherCalls = <Symbol>[];

  @override
  T? resolvePlatformSpecificImplementation<
    T extends FlutterLocalNotificationsPlatform
  >() => null;

  @override
  Future<void> zonedSchedule({
    required int id,
    required tz.TZDateTime scheduledDate,
    required NotificationDetails notificationDetails,
    required AndroidScheduleMode androidScheduleMode,
    String? title,
    String? body,
    String? payload,
    DateTimeComponents? matchDateTimeComponents,
  }) async {
    scheduled.add((
      id: id,
      title: title,
      body: body,
      payload: payload,
      scheduledDate: scheduledDate,
      notificationDetails: notificationDetails,
      androidScheduleMode: androidScheduleMode,
      matchDateTimeComponents: matchDateTimeComponents,
    ));
  }

  @override
  Future<void> cancel({required int id, String? tag}) async {
    cancelled.add(id);
  }

  @override
  dynamic noSuchMethod(Invocation invocation) {
    otherCalls.add(invocation.memberName);
    return Future<bool?>.value();
  }
}
