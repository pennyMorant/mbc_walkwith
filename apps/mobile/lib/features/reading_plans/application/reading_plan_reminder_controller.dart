import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../app/app_routes.dart';
import '../../../core/diagnostics/app_error_reporter.dart';
import '../../../core/platform/platform_localizations.dart';
import '../../notifications/application/notification_permission_controller.dart';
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
/// Every schedule first checks with [notificationPermissionProvider] that
/// the system shows this App's notifications. While it does not, nothing is
/// scheduled (iOS refuses it, Android would drop it) and the card says so
/// from the same provider; the member's own choice is not a failure, so
/// nothing is reported. Notifications allowed anywhere (the card, the Mine
/// switch, the system settings) schedule a reminder that is on.
///
/// Scheduling takes several platform calls and cancelling one, so the device
/// calls run one at a time, in the order they were asked for, and each reads
/// the settings when it runs. The member's last choice is what the device
/// holds, even when a reschedule from the App returning to the foreground is
/// still running as they turn the reminder off or pick a new time.
///
/// The notification text is in the language the App shows when it is
/// scheduled, so every schedule, including [rescheduleIfEnabled], uses the
/// current language.
class ReadingPlanReminderController
    extends Notifier<ReadingPlanReminderSettings> {
  /// The device calls asked for so far; each new one runs after it.
  Future<void> _deviceCalls = Future<void>.value();

  @override
  ReadingPlanReminderSettings build() {
    ref.listen<bool?>(
      notificationPermissionProvider.select(
        (permission) => permission.status?.allowsNotifications,
      ),
      (previous, next) {
        if (previous == false && next == true) {
          unawaited(rescheduleIfEnabled());
        }
      },
    );
    return ref.watch(readingPlanReminderRepositoryProvider).readSettings();
  }

  Future<void> setEnabled({required bool enabled}) async {
    state = state.copyWith(enabled: enabled);
    await _save(
      (repository) => repository.saveEnabled(enabled),
      context: 'saving the reading plan reminder switch',
    );
    await _syncSchedule();
  }

  Future<void> setTime({required int hour, required int minute}) async {
    final next = state.copyWith(hour: hour, minute: minute);
    state = next;
    await _save(
      (repository) => repository.saveTime(hour: hour, minute: minute),
      context: 'saving the reading plan reminder time',
    );
    if (next.enabled) {
      await _syncSchedule();
    }
  }

  /// Schedules a reminder that is on again; one that is off is left alone.
  ///
  /// `WalkWithApp` calls it at App start, on each return to the foreground
  /// and when the device language changes. The device can lose the reminder
  /// (an App update on iOS, a force stop on Android) and keeps the time zone
  /// and text it was scheduled with, so a member who travels or changes
  /// language without a cold start still gets it at the chosen time in the
  /// current zone and language. It waits for the device calls before it and
  /// schedules the settings as they are then. Nothing shows a failure here,
  /// so it is only reported.
  Future<void> rescheduleIfEnabled() async {
    if (!state.enabled) {
      return;
    }
    final errorReporter = ref.read(appErrorReporterProvider);
    try {
      await _inOrder(() async {
        final settings = state;
        if (settings.enabled) {
          await _schedule(settings);
        }
      });
    } catch (error, stack) {
      errorReporter.report(
        error,
        stack,
        context: 'rescheduling the reading plan reminder',
      );
    }
  }

  /// Makes the device match the settings as they are when this call's turn
  /// comes, not when it was asked for.
  Future<void> _syncSchedule() async {
    final errorReporter = ref.read(appErrorReporterProvider);
    try {
      await _inOrder(() async {
        final settings = state;
        if (!settings.enabled) {
          await ref.read(readingPlanReminderSchedulerProvider).cancel();
          return;
        }
        await _schedule(settings);
      });
    } catch (error, stack) {
      errorReporter.report(
        error,
        stack,
        context: 'scheduling the reading plan reminder',
      );
      rethrow;
    }
  }

  /// Runs [deviceCall] once every device call asked for before it is done.
  /// Its failure goes to its own caller and does not stop later calls.
  Future<void> _inOrder(Future<void> Function() deviceCall) {
    final next = _deviceCalls.then((_) => deviceCall());
    _deviceCalls = next.then<void>((_) {}, onError: (Object _) {});
    return next;
  }

  Future<void> _schedule(ReadingPlanReminderSettings settings) async {
    await ref.read(notificationPermissionProvider.notifier).current();
    if (ref.read(notificationPermissionProvider).blocksNotifications) {
      return;
    }
    final scheduler = ref.read(readingPlanReminderSchedulerProvider);
    final l10n = ref.read(appLocalizationsResolverProvider)();
    await scheduler.scheduleDaily(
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
