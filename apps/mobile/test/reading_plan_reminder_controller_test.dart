import 'dart:ui';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/app/app_routes.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/platform/platform_localizations.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/notifications/application/notification_permission_controller.dart';
import 'package:mbc_walkwith/features/notifications/data/system_notification_permission_service.dart';
import 'package:mbc_walkwith/features/notifications/domain/push_device.dart';
import 'package:mbc_walkwith/features/reading_plans/application/reading_plan_reminder_controller.dart';
import 'package:mbc_walkwith/features/reading_plans/data/reading_plan_reminder_repository.dart';
import 'package:mbc_walkwith/features/reading_plans/data/reading_plan_reminder_service.dart';
import 'package:mbc_walkwith/features/reading_plans/domain/reading_plan_reminder_settings.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'notification_permission_test_support.dart';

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

    await controller.setEnabled(enabled: true);

    expect(container.read(readingPlanReminderProvider).enabled, isTrue);
    expect(prefs.getBool('reading_plan_reminder_enabled_v1'), isTrue);
    expect(scheduler.calls, ['schedule 7:30 $_englishText']);

    await controller.setEnabled(enabled: false);

    expect(prefs.getBool('reading_plan_reminder_enabled_v1'), isFalse);
    expect(scheduler.calls.last, 'cancel');
  });

  test('a new time reschedules only while the reminder is on', () async {
    final (container, prefs, scheduler) = await _setUp({});
    final controller = container.read(readingPlanReminderProvider.notifier);

    await controller.setTime(hour: 6, minute: 15);

    expect(container.read(readingPlanReminderProvider).formattedTime, '06:15');
    expect(prefs.getInt('reading_plan_reminder_hour_v1'), 6);
    expect(prefs.getInt('reading_plan_reminder_minute_v1'), 15);
    expect(scheduler.calls, isEmpty);

    await controller.setEnabled(enabled: true);
    await controller.setTime(hour: 21, minute: 5);

    expect(scheduler.calls.last, startsWith('schedule 21:5 '));
  });

  test('a scheduling failure keeps the saved choice and is surfaced', () async {
    final (container, prefs, scheduler) = await _setUp({});
    scheduler.fail = true;

    await expectLater(
      container
          .read(readingPlanReminderProvider.notifier)
          .setEnabled(enabled: true),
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
        .setEnabled(enabled: true);

    expect(container.read(readingPlanReminderProvider).enabled, isTrue);
    expect(scheduler.calls.single, startsWith('schedule 7:30 '));
    expect(
      _reporter(container).recentReports.single.context,
      'saving the reading plan reminder switch',
    );
  });

  test('the reminder text is in the language the App shows', () async {
    final (container, _, scheduler) = await _setUp(
      {},
      locale: const Locale('es'),
    );

    await container
        .read(readingPlanReminderProvider.notifier)
        .setEnabled(enabled: true);

    expect(scheduler.calls, [
      'schedule 7:30 Recordatorio diario de lectura|'
          'Es momento de tu lectura bíblica de hoy.|'
          '${AppRoutePaths.myReadingPlans}',
    ]);
  });

  group('rescheduling (App start, foreground, language change)', () {
    test('a reminder that is on is scheduled again', () async {
      final (container, _, scheduler) = await _setUp({
        'reading_plan_reminder_enabled_v1': true,
        'reading_plan_reminder_hour_v1': 6,
        'reading_plan_reminder_minute_v1': 45,
      });

      await container
          .read(readingPlanReminderProvider.notifier)
          .rescheduleIfEnabled();

      expect(scheduler.calls, ['schedule 6:45 $_englishText']);
    });

    test('a reminder that is off is left alone', () async {
      final (container, _, scheduler) = await _setUp({
        'reading_plan_reminder_hour_v1': 6,
      });

      await container
          .read(readingPlanReminderProvider.notifier)
          .rescheduleIfEnabled();

      expect(scheduler.calls, isEmpty);
    });

    test('a reminder the device cannot schedule is only reported', () async {
      final (container, prefs, scheduler) = await _setUp({
        'reading_plan_reminder_enabled_v1': true,
      });
      scheduler.fail = true;

      await container
          .read(readingPlanReminderProvider.notifier)
          .rescheduleIfEnabled();

      expect(container.read(readingPlanReminderProvider).enabled, isTrue);
      expect(prefs.getBool('reading_plan_reminder_enabled_v1'), isTrue);
      expect(
        _reporter(container).recentReports.single.context,
        'rescheduling the reading plan reminder',
      );
    });
  });

  group('notifications the system blocks', () {
    test('turning the reminder on schedules nothing, reports nothing and '
        'says notifications are off', () async {
      final permissions = FakeNotificationPermissions(
        status: PushPermissionStatus.denied,
      );
      final (container, prefs, scheduler) = await _setUp(
        {},
        permissions: permissions,
      );

      await container
          .read(readingPlanReminderProvider.notifier)
          .setEnabled(enabled: true);

      expect(prefs.getBool('reading_plan_reminder_enabled_v1'), isTrue);
      expect(scheduler.calls, isEmpty);
      expect(_blocked(container), isTrue);
      expect(_reporter(container).recentReports, isEmpty);
    });

    test('every reschedule stays quiet until they are allowed in the system '
        'settings, and the return to the App schedules it', () async {
      final permissions = FakeNotificationPermissions(
        status: PushPermissionStatus.denied,
      );
      final (container, _, scheduler) = await _setUp({
        'reading_plan_reminder_enabled_v1': true,
        'push_notification_permission_requested_once': true,
      }, permissions: permissions);
      final controller = container.read(readingPlanReminderProvider.notifier);

      await controller.rescheduleIfEnabled();
      await controller.rescheduleIfEnabled();

      expect(scheduler.calls, isEmpty);
      expect(_reporter(container).recentReports, isEmpty);

      // Back from the system settings with notifications allowed.
      permissions.status = PushPermissionStatus.authorized;
      await container.read(notificationPermissionProvider.notifier).refresh();
      await pumpEventQueue();

      expect(scheduler.calls, ['schedule 7:30 $_englishText']);
      expect(_blocked(container), isFalse);
    });

    test('notifications turned on from any screen schedule it', () async {
      final permissions = FakeNotificationPermissions(
        status: PushPermissionStatus.denied,
        afterRequest: PushPermissionStatus.authorized,
      );
      final (container, _, scheduler) = await _setUp(
        {'reading_plan_reminder_enabled_v1': true},
        permissions: permissions,
        listened: false,
      );
      // My reading plans showed the card, then closed.
      final card = container.listen(readingPlanReminderProvider, (_, _) {});
      await container
          .read(readingPlanReminderProvider.notifier)
          .rescheduleIfEnabled();
      expect(_blocked(container), isTrue);
      card.close();
      expect(container.exists(readingPlanReminderProvider), isTrue);

      // The Mine switch or the notification center.
      await container.read(notificationPermissionProvider.notifier).allow();
      await pumpEventQueue();

      expect(permissions.requestCount, 1);
      expect(scheduler.calls, ['schedule 7:30 $_englishText']);
      expect(_blocked(container), isFalse);
      expect(_reporter(container).recentReports, isEmpty);
    });

    test('notifications turned on while it is off schedule nothing', () async {
      final permissions = FakeNotificationPermissions(
        status: PushPermissionStatus.denied,
        afterRequest: PushPermissionStatus.authorized,
      );
      final (container, _, scheduler) = await _setUp(
        {},
        permissions: permissions,
      );
      container.read(readingPlanReminderProvider);
      await container.read(notificationPermissionProvider.notifier).current();

      await container.read(notificationPermissionProvider.notifier).allow();
      await pumpEventQueue();

      expect(scheduler.calls, isEmpty);
    });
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

const _englishText =
    "Daily reading reminder|Time for today's Bible reading plan.|"
    '${AppRoutePaths.myReadingPlans}';

bool _blocked(ProviderContainer container) =>
    container.read(notificationPermissionProvider).blocksNotifications;

LocalAppErrorReporter _reporter(ProviderContainer container) {
  return container.read(appErrorReporterProvider) as LocalAppErrorReporter;
}

/// A container whose reminder is listened to for the whole test, unless
/// [listened] is false, as in the App once no screen shows it.
Future<(ProviderContainer, SharedPreferences, _FakeScheduler)> _setUp(
  Map<String, Object> saved, {
  bool unsaved = false,
  Locale locale = const Locale('en'),
  FakeNotificationPermissions? permissions,
  bool listened = true,
}) async {
  SharedPreferences.setMockInitialValues(saved);
  final prefs = await SharedPreferences.getInstance();
  final scheduler = _FakeScheduler();
  final container = ProviderContainer.test(
    overrides: [
      sharedPreferencesProvider.overrideWithValue(prefs),
      systemNotificationPermissionServiceProvider.overrideWithValue(
        permissions ?? FakeNotificationPermissions(),
      ),
      appErrorReporterProvider.overrideWithValue(
        LocalAppErrorReporter(logToConsole: false),
      ),
      readingPlanReminderSchedulerProvider.overrideWithValue(scheduler),
      appLocalizationsResolverProvider.overrideWithValue(
        () => appLocalizationsFor([locale]),
      ),
      if (unsaved)
        readingPlanReminderRepositoryProvider.overrideWithValue(
          _UnsavedReminderRepository(prefs),
        ),
    ],
  );
  if (listened) {
    container.listen(readingPlanReminderProvider, (_, _) {});
  }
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
