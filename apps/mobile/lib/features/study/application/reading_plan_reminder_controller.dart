import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../app/app_routes.dart';
import '../data/reading_plan_reminder_repository.dart';
import '../data/reading_plan_reminder_service.dart';
import '../domain/reading_plan_reminder_settings.dart';

final readingPlanReminderProvider =
    NotifierProvider<
      ReadingPlanReminderController,
      ReadingPlanReminderSettings
    >(ReadingPlanReminderController.new);

/// The daily reading plan reminder: keeps the saved switch and time, and
/// schedules or cancels the device notification to match.
class ReadingPlanReminderController
    extends Notifier<ReadingPlanReminderSettings> {
  @override
  ReadingPlanReminderSettings build() {
    try {
      return ref.watch(readingPlanReminderRepositoryProvider).readSettings();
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
      await ref
          .read(readingPlanReminderRepositoryProvider)
          .saveEnabled(enabled);
    } catch (_) {}
    await _syncSchedule(
      next,
      notificationTitle: notificationTitle,
      notificationBody: notificationBody,
    );
  }

  Future<void> setTime({
    required int hour,
    required int minute,
    required String notificationTitle,
    required String notificationBody,
  }) async {
    final next = state.copyWith(hour: hour, minute: minute);
    state = next;
    try {
      await ref
          .read(readingPlanReminderRepositoryProvider)
          .saveTime(hour: hour, minute: minute);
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
