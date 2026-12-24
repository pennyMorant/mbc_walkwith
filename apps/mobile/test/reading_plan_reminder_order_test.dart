import 'dart:async';
import 'dart:ui';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/platform/platform_localizations.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/notifications/data/system_notification_permission_service.dart';
import 'package:mbc_walkwith/features/reading_plans/application/reading_plan_reminder_controller.dart';
import 'package:mbc_walkwith/features/reading_plans/data/reading_plan_reminder_service.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'notification_permission_test_support.dart';

/// Device calls land in whatever order the member and the App ask for them;
/// the device must end up with the member's last choice.
void main() {
  test('turning the reminder off while a foreground reschedule runs leaves '
      'it off', () async {
    final (container, scheduler) = await _setUp({
      'reading_plan_reminder_enabled_v1': true,
    });
    final controller = container.read(readingPlanReminderProvider.notifier);

    final resume = controller.rescheduleIfEnabled();
    await _settle();
    final off = controller.setEnabled(enabled: false);
    await _settle();
    scheduler.release(0);
    await resume;
    await off;

    expect(container.read(readingPlanReminderProvider).enabled, isFalse);
    expect(scheduler.scheduled, isNull);
    expect(scheduler.calls, ['schedule 7:30', 'cancel']);
  });

  test('a new time picked while a foreground reschedule runs is the one the '
      'device keeps', () async {
    final (container, scheduler) = await _setUp({
      'reading_plan_reminder_enabled_v1': true,
      'reading_plan_reminder_hour_v1': 7,
      'reading_plan_reminder_minute_v1': 30,
    });
    final controller = container.read(readingPlanReminderProvider.notifier);

    final resume = controller.rescheduleIfEnabled();
    await _settle();
    final change = controller.setTime(hour: 21, minute: 0);
    await _settle();
    // The new time waits for the reschedule that started first.
    expect(scheduler.calls, ['schedule 7:30']);
    scheduler.release(0);
    await resume;
    await _settle();
    scheduler.release(1);
    await change;

    expect(container.read(readingPlanReminderProvider).formattedTime, '21:00');
    expect(scheduler.scheduled, '21:0');
  });

  test('switching on and quickly off leaves the reminder off', () async {
    final (container, scheduler) = await _setUp({});
    final controller = container.read(readingPlanReminderProvider.notifier);

    final on = controller.setEnabled(enabled: true);
    await _settle();
    final off = controller.setEnabled(enabled: false);
    await _settle();
    scheduler.release(0);
    await on;
    await off;

    expect(container.read(readingPlanReminderProvider).enabled, isFalse);
    expect(scheduler.scheduled, isNull);
  });

  test('a device call that fails does not hold up the next one', () async {
    final (container, scheduler) = await _setUp({});
    final controller = container.read(readingPlanReminderProvider.notifier);

    final on = controller.setEnabled(enabled: true);
    await _settle();
    final off = controller.setEnabled(enabled: false);
    await _settle();
    scheduler.fail(0);

    await expectLater(on, throwsStateError);
    await off;
    expect(scheduler.calls, ['schedule 7:30', 'cancel']);
    expect(scheduler.scheduled, isNull);
  });
}

Future<void> _settle() async {
  for (var i = 0; i < 10; i += 1) {
    await Future<void>.delayed(Duration.zero);
  }
}

/// Models the real scheduler: scheduleDaily awaits the channel and the time
/// zone lookup before zonedSchedule replaces the notification, and cancel is
/// one platform call. [scheduled] is what the device ends up holding.
class _GatedScheduler implements ReadingPlanReminderScheduler {
  final _gates = <Completer<void>>[];
  final calls = <String>[];
  String? scheduled;

  void release(int index) => _gates[index].complete();

  void fail(int index) =>
      _gates[index].completeError(StateError('notifications unavailable'));

  @override
  Future<void> scheduleDaily({
    required int hour,
    required int minute,
    required String title,
    required String body,
    required String payload,
  }) async {
    calls.add('schedule $hour:$minute');
    final gate = Completer<void>();
    _gates.add(gate);
    await gate.future;
    scheduled = '$hour:$minute';
  }

  @override
  Future<void> cancel() async {
    calls.add('cancel');
    scheduled = null;
  }
}

Future<(ProviderContainer, _GatedScheduler)> _setUp(
  Map<String, Object> saved,
) async {
  SharedPreferences.setMockInitialValues(saved);
  final prefs = await SharedPreferences.getInstance();
  final scheduler = _GatedScheduler();
  final container = ProviderContainer.test(
    overrides: [
      sharedPreferencesProvider.overrideWithValue(prefs),
      systemNotificationPermissionServiceProvider.overrideWithValue(
        FakeNotificationPermissions(),
      ),
      appErrorReporterProvider.overrideWithValue(
        LocalAppErrorReporter(logToConsole: false),
      ),
      readingPlanReminderSchedulerProvider.overrideWithValue(scheduler),
      appLocalizationsResolverProvider.overrideWithValue(
        () => appLocalizationsFor([const Locale('en')]),
      ),
    ],
  );
  container.listen(readingPlanReminderProvider, (_, _) {});
  return (container, scheduler);
}
