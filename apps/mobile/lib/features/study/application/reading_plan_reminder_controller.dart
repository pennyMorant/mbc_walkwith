import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../app/app_routes.dart';
import '../../../core/diagnostics/app_error_reporter.dart';
import '../../../core/platform/platform_localizations.dart';
import '../../../core/storage/shared_preferences_provider.dart';
import '../../notifications/application/push_permission_requests.dart';
import '../../notifications/data/system_notification_permission_service.dart';
import '../data/reading_plan_reminder_repository.dart';
import '../data/reading_plan_reminder_service.dart';
import '../domain/reading_plan_reminder_settings.dart';

final readingPlanReminderProvider =
    NotifierProvider<
      ReadingPlanReminderController,
      ReadingPlanReminderSettings
    >(ReadingPlanReminderController.new);

/// Whether the system blocks this App's notifications, as the reminder found
/// when it last scheduled; false until then. A reminder that is on cannot
/// arrive while they are blocked, so the card says so.
final readingPlanReminderBlockedProvider =
    NotifierProvider<ReadingPlanReminderBlocked, bool>(
      ReadingPlanReminderBlocked.new,
    );

class ReadingPlanReminderBlocked extends Notifier<bool> {
  @override
  bool build() => false;

  void update({required bool blocked}) => state = blocked;
}

/// The daily reading plan reminder: keeps the saved switch and time, and
/// schedules or cancels the device notification to match.
///
/// A change that cannot be saved still applies for this session and is
/// reported. A change the device cannot schedule keeps the saved choice, is
/// reported, and is rethrown so the screen tells the member.
///
/// Every schedule first checks that the system shows this App's
/// notifications. While it does not, nothing is scheduled (iOS refuses it,
/// Android would drop it) and [readingPlanReminderBlockedProvider] says so;
/// the member's own choice is not a failure, so nothing is reported. The
/// card offers [allowNotifications], and the next reschedule picks the
/// reminder up once they are allowed.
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

  /// Asks for notifications, for the card's "turn on" action: the system
  /// prompt while it can still ask, otherwise the App's notification
  /// settings, after which the return to the App reschedules. The ask counts
  /// as the member's own, so the App's first start does not ask again.
  Future<void> allowNotifications() async {
    final errorReporter = ref.read(appErrorReporterProvider);
    final permissions = ref.read(systemNotificationPermissionServiceProvider);
    try {
      await PushPermissionRequests(
        permissions: permissions,
        preferences: ref.read(sharedPreferencesProvider),
      ).askNow();
      if (!(await permissions.currentStatus()).allowsNotifications) {
        await permissions.openSettings();
        return;
      }
    } catch (error, stack) {
      errorReporter.report(
        error,
        stack,
        context: 'turning on notifications for the reading plan reminder',
      );
      rethrow;
    }
    await _syncSchedule();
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
    final permissions = ref.read(systemNotificationPermissionServiceProvider);
    final blocked =
        permissions.isSupported &&
        !(await permissions.currentStatus()).allowsNotifications;
    ref
        .read(readingPlanReminderBlockedProvider.notifier)
        .update(blocked: blocked);
    if (blocked) {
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
