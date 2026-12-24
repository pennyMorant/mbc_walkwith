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

  /// The status-bar icon: the launcher's monochrome layer. Android draws a
  /// small icon from its alpha only, so the full-color adaptive launcher
  /// icon shows as a blob, and Android 8.0 fails to post a notification
  /// whose small icon is adaptive. `res/raw/keep.xml` keeps the drawable in
  /// release builds, since the plugin looks it up by name.
  static const androidIcon = '@drawable/ic_launcher_monochrome';

  // The plugin is one object for the whole App: LocalNotifications
  // initializes it at App start and owns the tap handler that opens the
  // payload. Scheduling needs no initialization when each notification names
  // its own icon and how it is shown while the App is open.
  static const _details = NotificationDetails(
    android: AndroidNotificationDetails(
      channelId,
      channelName,
      icon: androidIcon,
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
    // still comes at the device clock's hour:minute, but the repeat keeps
    // that UTC time. After a daylight-saving change it comes an hour off
    // every day until the App reschedules it at its next start or return to
    // the foreground.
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
/// the hour and minute the plugin repeats are the ones the member chose. iOS
/// repeats that wall-clock time in its zone. Android (plugin 21.0.0) works
/// out each next date itself, from today, and stores the local time it
/// lands on: a chosen time inside the hour the spring change skips (02:30
/// in the US) fires an hour late that day and then every day after, until
/// the App reschedules it at its next start or return to the foreground.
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
