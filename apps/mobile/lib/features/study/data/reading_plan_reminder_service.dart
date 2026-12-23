import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:timezone/timezone.dart' as tz;

import '../../../core/platform/device_time_zone.dart';

abstract class ReadingPlanReminderScheduler {
  /// Shows the reminder every day at [hour]:[minute] on the device's clock,
  /// replacing any reminder scheduled before.
  Future<void> scheduleDaily({
    required int hour,
    required int minute,
    required String title,
    required String body,
    required String payload,
  });

  Future<void> cancel();
}

class LocalNotificationsReadingPlanReminderScheduler
    implements ReadingPlanReminderScheduler {
  LocalNotificationsReadingPlanReminderScheduler({
    required DeviceTimeZone timeZone,
    FlutterLocalNotificationsPlugin? plugin,
    DateTime Function()? clock,
  }) : _timeZone = timeZone,
       _plugin = plugin ?? FlutterLocalNotificationsPlugin(),
       _clock = clock ?? DateTime.now;

  static const int notificationId = 4201;
  static const String channelId = 'reading_plan_reminders';
  static const String channelName = 'Reading Plan Reminders';

  // The plugin is one object for the whole App, and initializing it again
  // would replace the tap handler push notifications register. Scheduling
  // needs no initialization when each notification names its own icon and
  // how it is shown while the App is open.
  static const _details = NotificationDetails(
    android: AndroidNotificationDetails(
      channelId,
      channelName,
      icon: '@mipmap/ic_launcher',
      importance: Importance.defaultImportance,
      priority: Priority.defaultPriority,
    ),
    iOS: DarwinNotificationDetails(
      presentAlert: true,
      presentBanner: true,
      presentList: true,
      presentSound: true,
    ),
  );

  final DeviceTimeZone _timeZone;
  final FlutterLocalNotificationsPlugin _plugin;
  final DateTime Function() _clock;

  @override
  Future<void> scheduleDaily({
    required int hour,
    required int minute,
    required String title,
    required String body,
    required String payload,
  }) async {
    const channel = AndroidNotificationChannel(
      channelId,
      channelName,
      description: 'Daily Bible reading plan reminders',
      importance: Importance.defaultImportance,
    );
    await _plugin
        .resolvePlatformSpecificImplementation<
          AndroidFlutterLocalNotificationsPlugin
        >()
        ?.createNotificationChannel(channel);

    await _plugin.zonedSchedule(
      id: notificationId,
      title: title,
      body: body,
      scheduledDate: await _firstReminderTime(hour: hour, minute: minute),
      notificationDetails: _details,
      // A reading reminder needs no exact alarm, and inexact alarms need no
      // exact-alarm permission on Android 14 and later.
      androidScheduleMode: AndroidScheduleMode.inexactAllowWhileIdle,
      // Repeats daily at the same time of day in the zone of scheduledDate.
      matchDateTimeComponents: DateTimeComponents.time,
      payload: payload,
    );
  }

  @override
  Future<void> cancel() async {
    await _plugin.cancel(id: notificationId);
  }

  Future<tz.TZDateTime> _firstReminderTime({
    required int hour,
    required int minute,
  }) async {
    final now = _clock();
    final zone = await _timeZone.current();
    if (zone != null) {
      return nextDailyReminderTime(
        tz.TZDateTime.from(now, zone),
        hour: hour,
        minute: minute,
      );
    }
    // The device zone is unknown (already reported): the first reminder
    // still comes at the device clock's hour:minute, and the repeat keeps
    // that UTC time until the App starts again and reschedules, so after a
    // daylight-saving change it can be an hour off once.
    return tz.TZDateTime.from(
      nextLocalDailyReminderTime(now, hour: hour, minute: minute),
      tz.UTC,
    );
  }
}

/// The first [hour]:[minute] on the wall clock of [now]'s zone that is
/// later than [now]: today while it is still ahead, otherwise tomorrow.
///
/// A day whose clock skips that time for daylight saving is passed over, so
/// the daily repeat, which matches the hour and minute of this result, keeps
/// the time the member chose.
tz.TZDateTime nextDailyReminderTime(
  tz.TZDateTime now, {
  required int hour,
  required int minute,
}) {
  return _firstAfter(
    now,
    hour: hour,
    minute: minute,
    onDay: (day) => tz.TZDateTime(
      now.location,
      now.year,
      now.month,
      now.day + day,
      hour,
      minute,
    ),
  );
}

/// [nextDailyReminderTime] on the device clock, for when the device zone has
/// no IANA name to schedule in.
DateTime nextLocalDailyReminderTime(
  DateTime now, {
  required int hour,
  required int minute,
}) {
  final local = now.toLocal();
  return _firstAfter(
    local,
    hour: hour,
    minute: minute,
    onDay: (day) =>
        DateTime(local.year, local.month, local.day + day, hour, minute),
  );
}

T _firstAfter<T extends DateTime>(
  DateTime now, {
  required int hour,
  required int minute,
  required T Function(int day) onDay,
}) {
  RangeError.checkValueInInterval(hour, 0, 23, 'hour');
  RangeError.checkValueInInterval(minute, 0, 59, 'minute');
  // A clock skips at most one stretch a day, so one of three days has it.
  for (var day = 0; day < 3; day++) {
    final candidate = onDay(day);
    if (candidate.isAfter(now) &&
        candidate.hour == hour &&
        candidate.minute == minute) {
      return candidate;
    }
  }
  throw StateError('No $hour:$minute in the three days after $now');
}

final readingPlanReminderSchedulerProvider =
    Provider<ReadingPlanReminderScheduler>((ref) {
      return LocalNotificationsReadingPlanReminderScheduler(
        timeZone: ref.watch(deviceTimeZoneProvider),
      );
    });
