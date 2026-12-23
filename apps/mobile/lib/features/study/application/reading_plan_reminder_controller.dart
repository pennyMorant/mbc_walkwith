import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../app/app_routes.dart';
import '../../../core/diagnostics/app_error_reporter.dart';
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
///
/// A change that cannot be saved still applies for this session and is
/// reported. A change the device cannot schedule keeps the saved choice, is
/// reported, and is rethrown so the screen tells the member.
class ReadingPlanReminderController
    extends Notifier<ReadingPlanReminderSettings> {
  @override
  ReadingPlanReminderSettings build() {
    return ref.watch(readingPlanReminderRepositoryProvider).readSettings();
  }

  Future<void> setEnabled({
    required bool enabled,
    required String notificationTitle,
    required String notificationBody,
  }) async {
    final next = state.copyWith(enabled: enabled);
    state = next;
    await _save(
      (repository) => repository.saveEnabled(enabled),
      context: 'saving the reading plan reminder switch',
    );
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
    await _save(
      (repository) => repository.saveTime(hour: hour, minute: minute),
      context: 'saving the reading plan reminder time',
    );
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
    final errorReporter = ref.read(appErrorReporterProvider);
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
    } catch (error, stack) {
      errorReporter.report(
        error,
        stack,
        context: 'scheduling the reading plan reminder',
      );
      rethrow;
    }
  }

  Future<void> _save(
    Future<void> Function(ReadingPlanReminderRepository repository) write, {
    required String context,
  }) async {
    final errorReporter = ref.read(appErrorReporterProvider);
    try {
      await write(ref.read(readingPlanReminderRepositoryProvider));
    } catch (error, stack) {
      // The new choice still applies until the App restarts.
      errorReporter.report(error, stack, context: context);
    }
  }
}
