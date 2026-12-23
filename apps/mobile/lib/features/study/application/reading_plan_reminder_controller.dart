import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../app/app_routes.dart';
import '../../../core/diagnostics/app_error_reporter.dart';
import '../../../core/platform/platform_localizations.dart';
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
///
/// The notification text is in the language the App shows when it is
/// scheduled, so every schedule, including the one at App start, uses the
/// current language.
class ReadingPlanReminderController
    extends Notifier<ReadingPlanReminderSettings> {
  @override
  ReadingPlanReminderSettings build() {
    return ref.watch(readingPlanReminderRepositoryProvider).readSettings();
  }

  Future<void> setEnabled({required bool enabled}) async {
    final next = state.copyWith(enabled: enabled);
    state = next;
    await _save(
      (repository) => repository.saveEnabled(enabled),
      context: 'saving the reading plan reminder switch',
    );
    await _syncSchedule(next);
  }

  Future<void> setTime({required int hour, required int minute}) async {
    final next = state.copyWith(hour: hour, minute: minute);
    state = next;
    await _save(
      (repository) => repository.saveTime(hour: hour, minute: minute),
      context: 'saving the reading plan reminder time',
    );
    if (next.enabled) {
      await _syncSchedule(next);
    }
  }

  /// Schedules a reminder that is on again, once per App start. The device
  /// can lose it (an App update on iOS, a force stop on Android) and keeps
  /// the time zone it was scheduled in. Nothing shows a failure here, so it
  /// is only reported.
  Future<void> rescheduleOnStart() async {
    final settings = state;
    if (!settings.enabled) {
      return;
    }
    final errorReporter = ref.read(appErrorReporterProvider);
    try {
      await _schedule(settings);
    } catch (error, stack) {
      errorReporter.report(
        error,
        stack,
        context: 'rescheduling the reading plan reminder at App start',
      );
    }
  }

  Future<void> _syncSchedule(ReadingPlanReminderSettings settings) async {
    final errorReporter = ref.read(appErrorReporterProvider);
    try {
      if (!settings.enabled) {
        await ref.read(readingPlanReminderSchedulerProvider).cancel();
        return;
      }
      await _schedule(settings);
    } catch (error, stack) {
      errorReporter.report(
        error,
        stack,
        context: 'scheduling the reading plan reminder',
      );
      rethrow;
    }
  }

  Future<void> _schedule(ReadingPlanReminderSettings settings) {
    final scheduler = ref.read(readingPlanReminderSchedulerProvider);
    final l10n = ref.read(appLocalizationsResolverProvider)();
    return scheduler.scheduleDaily(
      hour: settings.hour,
      minute: settings.minute,
      title: l10n.readingPlanReminderTitle,
      body: l10n.readingPlanReminderNotificationBody,
      payload: AppRoutePaths.myReadingPlans,
    );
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
