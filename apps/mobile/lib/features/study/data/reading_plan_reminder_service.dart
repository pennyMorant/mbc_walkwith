import 'package:flutter/material.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../app/app_routes.dart';
import '../../../core/storage/shared_preferences_provider.dart';

class ReadingPlanReminderSettings {
  const ReadingPlanReminderSettings({
    this.enabled = false,
    this.hour = 7,
    this.minute = 30,
  });

  final bool enabled;
  final int hour;
  final int minute;

  TimeOfDay get timeOfDay => TimeOfDay(hour: hour, minute: minute);

  String get formattedTime =>
      '${hour.toString().padLeft(2, '0')}:${minute.toString().padLeft(2, '0')}';

  ReadingPlanReminderSettings copyWith({
    bool? enabled,
    int? hour,
    int? minute,
  }) {
    return ReadingPlanReminderSettings(
      enabled: enabled ?? this.enabled,
      hour: hour ?? this.hour,
      minute: minute ?? this.minute,
    );
  }

  @override
  bool operator ==(Object other) {
    return identical(this, other) ||
        other is ReadingPlanReminderSettings &&
            other.enabled == enabled &&
            other.hour == hour &&
            other.minute == minute;
  }

  @override
  int get hashCode => Object.hash(enabled, hour, minute);
}

abstract class ReadingPlanReminderScheduler {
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
    FlutterLocalNotificationsPlugin? plugin,
  }) : _plugin = plugin ?? FlutterLocalNotificationsPlugin();

  static const int notificationId = 4201;
  static const String channelId = 'reading_plan_reminders';
  static const String channelName = 'Reading Plan Reminders';

  final FlutterLocalNotificationsPlugin _plugin;
  bool _initialized = false;

  Future<void> _ensureInitialized() async {
    if (_initialized) {
      return;
    }
    const settings = InitializationSettings(
      android: AndroidInitializationSettings('@mipmap/ic_launcher'),
      iOS: DarwinInitializationSettings(
        requestAlertPermission: false,
        requestBadgePermission: false,
        requestSoundPermission: false,
      ),
    );
    await _plugin.initialize(settings: settings);
    _initialized = true;
  }

  @override
  Future<void> scheduleDaily({
    required int hour,
    required int minute,
    required String title,
    required String body,
    required String payload,
  }) async {
    await _ensureInitialized();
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

    await _plugin.periodicallyShow(
      id: notificationId,
      title: title,
      body: body,
      repeatInterval: RepeatInterval.daily,
      notificationDetails: const NotificationDetails(
        android: AndroidNotificationDetails(
          channelId,
          channelName,
          importance: Importance.defaultImportance,
          priority: Priority.defaultPriority,
        ),
        iOS: DarwinNotificationDetails(),
      ),
      androidScheduleMode: AndroidScheduleMode.inexactAllowWhileIdle,
      payload: payload,
    );
  }

  @override
  Future<void> cancel() async {
    await _ensureInitialized();
    await _plugin.cancel(id: notificationId);
  }
}

final readingPlanReminderSchedulerProvider =
    Provider<ReadingPlanReminderScheduler>((ref) {
      return LocalNotificationsReadingPlanReminderScheduler();
    });

class ReadingPlanReminderController
    extends Notifier<ReadingPlanReminderSettings> {
  static const _enabledKey = 'reading_plan_reminder_enabled_v1';
  static const _hourKey = 'reading_plan_reminder_hour_v1';
  static const _minuteKey = 'reading_plan_reminder_minute_v1';

  @override
  ReadingPlanReminderSettings build() {
    try {
      final prefs = ref.watch(sharedPreferencesProvider);
      return ReadingPlanReminderSettings(
        enabled: prefs.getBool(_enabledKey) ?? false,
        hour: (prefs.getInt(_hourKey) ?? 7).clamp(0, 23),
        minute: (prefs.getInt(_minuteKey) ?? 30).clamp(0, 59),
      );
    } catch (_) {
      return const ReadingPlanReminderSettings();
    }
  }

  Future<void> setEnabled({
    required bool enabled,
    required String notificationTitle,
    required String notificationBody,
  }) async {
    final next = state.copyWith(enabled: enabled);
    state = next;
    try {
      final prefs = ref.read(sharedPreferencesProvider);
      await prefs.setBool(_enabledKey, enabled);
    } catch (_) {}
    await _syncSchedule(
      next,
      notificationTitle: notificationTitle,
      notificationBody: notificationBody,
    );
  }

  Future<void> setTime({
    required TimeOfDay time,
    required String notificationTitle,
    required String notificationBody,
  }) async {
    final next = state.copyWith(hour: time.hour, minute: time.minute);
    state = next;
    try {
      final prefs = ref.read(sharedPreferencesProvider);
      await prefs.setInt(_hourKey, time.hour);
      await prefs.setInt(_minuteKey, time.minute);
    } catch (_) {}
    if (next.enabled) {
      await _syncSchedule(
        next,
        notificationTitle: notificationTitle,
        notificationBody: notificationBody,
      );
    }
  }

  Future<void> _syncSchedule(
    ReadingPlanReminderSettings settings, {
    required String notificationTitle,
    required String notificationBody,
  }) async {
    final scheduler = ref.read(readingPlanReminderSchedulerProvider);
    try {
      if (!settings.enabled) {
        await scheduler.cancel();
        return;
      }
      await scheduler.scheduleDaily(
        hour: settings.hour,
        minute: settings.minute,
        title: notificationTitle,
        body: notificationBody,
        payload: AppRoutePaths.myReadingPlans,
      );
    } catch (_) {
      // Keep local preference saved even if OS notification scheduling fails.
    }
  }
}

final readingPlanReminderProvider =
    NotifierProvider<ReadingPlanReminderController, ReadingPlanReminderSettings>(
      ReadingPlanReminderController.new,
    );
