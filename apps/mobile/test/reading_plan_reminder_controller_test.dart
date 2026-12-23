import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/app/app_routes.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/study/application/reading_plan_reminder_controller.dart';
import 'package:mbc_walkwith/features/study/data/reading_plan_reminder_repository.dart';
import 'package:mbc_walkwith/features/study/data/reading_plan_reminder_service.dart';
import 'package:mbc_walkwith/features/study/domain/reading_plan_reminder_settings.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  test('starts off at 07:30 when nothing is saved', () async {
    final (container, _, _) = await _setUp({});

    expect(
      container.read(readingPlanReminderProvider),
      const ReadingPlanReminderSettings(enabled: false, hour: 7, minute: 30),
    );
  });

  test('reads the saved switch and keeps the saved time in range', () async {
    final (container, _, _) = await _setUp({
      'reading_plan_reminder_enabled_v1': true,
      'reading_plan_reminder_hour_v1': 30,
      'reading_plan_reminder_minute_v1': -5,
    });

    expect(
      container.read(readingPlanReminderProvider),
      const ReadingPlanReminderSettings(enabled: true, hour: 23, minute: 0),
    );
  });

  test('turning it on saves and schedules the daily reminder', () async {
    final (container, prefs, scheduler) = await _setUp({});
    final controller = container.read(readingPlanReminderProvider.notifier);

    await controller.setEnabled(
      enabled: true,
      notificationTitle: 'Reminder',
      notificationBody: 'Read today',
    );

    expect(container.read(readingPlanReminderProvider).enabled, isTrue);
    expect(prefs.getBool('reading_plan_reminder_enabled_v1'), isTrue);
    expect(scheduler.calls, [
      'schedule 7:30 Reminder|Read today|${AppRoutePaths.myReadingPlans}',
    ]);

    await controller.setEnabled(
      enabled: false,
      notificationTitle: 'Reminder',
      notificationBody: 'Read today',
    );

    expect(prefs.getBool('reading_plan_reminder_enabled_v1'), isFalse);
    expect(scheduler.calls.last, 'cancel');
  });

  test('a new time reschedules only while the reminder is on', () async {
    final (container, prefs, scheduler) = await _setUp({});
    final controller = container.read(readingPlanReminderProvider.notifier);

    await controller.setTime(
      hour: 6,
      minute: 15,
      notificationTitle: 'Reminder',
      notificationBody: 'Read today',
    );

    expect(container.read(readingPlanReminderProvider).formattedTime, '06:15');
    expect(prefs.getInt('reading_plan_reminder_hour_v1'), 6);
    expect(prefs.getInt('reading_plan_reminder_minute_v1'), 15);
    expect(scheduler.calls, isEmpty);

    await controller.setEnabled(
      enabled: true,
      notificationTitle: 'Reminder',
      notificationBody: 'Read today',
    );
    await controller.setTime(
      hour: 21,
      minute: 5,
      notificationTitle: 'Reminder',
      notificationBody: 'Read today',
    );

    expect(scheduler.calls.last, startsWith('schedule 21:5 '));
  });

  test('a scheduling failure keeps the saved choice and is surfaced', () async {
    final (container, prefs, scheduler) = await _setUp({});
    scheduler.fail = true;

    await expectLater(
      container
          .read(readingPlanReminderProvider.notifier)
          .setEnabled(
            enabled: true,
            notificationTitle: 'Reminder',
            notificationBody: 'Read today',
          ),
      throwsStateError,
    );

    expect(container.read(readingPlanReminderProvider).enabled, isTrue);
    expect(prefs.getBool('reading_plan_reminder_enabled_v1'), isTrue);
    expect(
      _reporter(container).recentReports.single.context,
      'scheduling the reading plan reminder',
    );
  });

  test('a choice that cannot be saved is reported and still applies', () async {
    final (container, _, scheduler) = await _setUp({}, unsaved: true);

    await container
        .read(readingPlanReminderProvider.notifier)
        .setEnabled(
          enabled: true,
          notificationTitle: 'Reminder',
          notificationBody: 'Read today',
        );

    expect(container.read(readingPlanReminderProvider).enabled, isTrue);
    expect(scheduler.calls.single, startsWith('schedule 7:30 '));
    expect(
      _reporter(container).recentReports.single.context,
      'saving the reading plan reminder switch',
    );
  });

  test('missing preferences are not read as a reminder that is off', () {
    final container = ProviderContainer.test();

    expect(
      () => container.read(readingPlanReminderProvider),
      throwsA(
        predicate(
          (error) => '$error'.contains('SharedPreferences must be overridden'),
        ),
      ),
    );
  });
}

LocalAppErrorReporter _reporter(ProviderContainer container) {
  return container.read(appErrorReporterProvider) as LocalAppErrorReporter;
}

Future<(ProviderContainer, SharedPreferences, _FakeScheduler)> _setUp(
  Map<String, Object> saved, {
  bool unsaved = false,
}) async {
  SharedPreferences.setMockInitialValues(saved);
  final prefs = await SharedPreferences.getInstance();
  final scheduler = _FakeScheduler();
  final container = ProviderContainer.test(
    overrides: [
      sharedPreferencesProvider.overrideWithValue(prefs),
      appErrorReporterProvider.overrideWithValue(
        LocalAppErrorReporter(logToConsole: false),
      ),
      readingPlanReminderSchedulerProvider.overrideWithValue(scheduler),
      if (unsaved)
        readingPlanReminderRepositoryProvider.overrideWithValue(
          _UnsavedReminderRepository(prefs),
        ),
    ],
  );
  container.listen(readingPlanReminderProvider, (_, _) {});
  return (container, prefs, scheduler);
}

class _FakeScheduler implements ReadingPlanReminderScheduler {
  final calls = <String>[];
  bool fail = false;

  @override
  Future<void> scheduleDaily({
    required int hour,
    required int minute,
    required String title,
    required String body,
    required String payload,
  }) async {
    if (fail) {
      throw StateError('notifications unavailable');
    }
    calls.add('schedule $hour:$minute $title|$body|$payload');
  }

  @override
  Future<void> cancel() async {
    if (fail) {
      throw StateError('notifications unavailable');
    }
    calls.add('cancel');
  }
}

class _UnsavedReminderRepository extends ReadingPlanReminderRepository {
  _UnsavedReminderRepository(super.preferences);

  @override
  Future<void> saveEnabled(bool enabled) async {
    throw StateError('preferences write failed');
  }
}
