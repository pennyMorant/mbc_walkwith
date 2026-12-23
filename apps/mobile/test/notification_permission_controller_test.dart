import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/notifications/application/notification_permission_controller.dart';
import 'package:mbc_walkwith/features/notifications/data/system_notification_permission_service.dart';
import 'package:mbc_walkwith/features/notifications/domain/push_device.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'notification_permission_test_support.dart';

const _askedKey = 'push_notification_permission_requested_once';

void main() {
  test('notifications the App never asked for are not determined yet, and '
      'refused once it asked', () async {
    final system = FakeNotificationPermissions(
      status: PushPermissionStatus.denied,
    );
    final harness = await _Harness.create(system);

    await harness.controller.current();
    expect(harness.state.status, PushPermissionStatus.notDetermined);
    expect(harness.state.blocksNotifications, isTrue);

    await harness.controller.askOnFirstStart();
    expect(system.requestCount, 1);
    expect(harness.state.status, PushPermissionStatus.denied);
    expect(harness.state.blocksNotifications, isTrue);
  });

  test('the first start asks once per install', () async {
    final system = FakeNotificationPermissions(
      status: PushPermissionStatus.denied,
      afterRequest: PushPermissionStatus.authorized,
    );
    final harness = await _Harness.create(system);

    await harness.controller.askOnFirstStart();
    expect(system.requestCount, 1);
    expect(harness.state.status, PushPermissionStatus.authorized);
    expect(harness.preferences.getBool(_askedKey), isTrue);

    // The next start only reads it.
    system.status = PushPermissionStatus.denied;
    final next = await _Harness.create(system, saved: {_askedKey: true});
    await next.controller.askOnFirstStart();
    expect(system.requestCount, 1);
    expect(next.state.status, PushPermissionStatus.denied);
  });

  test('a first start that finds notifications allowed does not prompt and '
      'does not ask on later starts', () async {
    final system = FakeNotificationPermissions();
    final harness = await _Harness.create(system);

    await harness.controller.askOnFirstStart();

    expect(system.requestCount, 0);
    expect(harness.state.allowsNotifications, isTrue);
    expect(harness.preferences.getBool(_askedKey), isTrue);
  });

  test('a failed first-start ask is reported, shown and tried again on the '
      'next start', () async {
    final system = FakeNotificationPermissions(
      status: PushPermissionStatus.denied,
    )..requestFailure = StateError('permission prompt unavailable');
    final harness = await _Harness.create(system);

    await harness.controller.askOnFirstStart();

    expect(system.requestCount, 1);
    expect(harness.preferences.getBool(_askedKey), isNot(true));
    expect(harness.state.lastError, isA<StateError>());
    expect(harness.reportContexts, ['requesting notification permission']);

    system.requestFailure = null;
    await harness.controller.askOnFirstStart();
    expect(system.requestCount, 2);
    expect(harness.preferences.getBool(_askedKey), isTrue);
    expect(harness.state.lastError, isNull);
  });

  test('reads wait for the prompt to be answered', () async {
    final system = _PromptingPermissions();
    final harness = await _Harness.create(system);

    final asking = harness.controller.askOnFirstStart();
    final reading = harness.controller.current();
    await pumpEventQueue();
    expect(system.prompting, isTrue);
    expect(harness.state.status, isNull);

    system.answer(PushPermissionStatus.authorized);
    await asking;
    expect(await reading, PushPermissionStatus.authorized);
    expect(harness.states, [PushPermissionStatus.authorized]);
  });

  group('turning notifications on', () {
    test('asks with the system prompt while the App never asked', () async {
      final system = FakeNotificationPermissions(
        status: PushPermissionStatus.denied,
        afterRequest: PushPermissionStatus.authorized,
      );
      final harness = await _Harness.create(system);

      await harness.controller.allow();

      expect(system.requestCount, 1);
      expect(system.openSettingsCount, 0);
      expect(harness.state.allowsNotifications, isTrue);
      expect(harness.preferences.getBool(_askedKey), isTrue);
    });

    test(
      'a refused prompt stands; the next try opens the system settings',
      () async {
        final system = FakeNotificationPermissions(
          status: PushPermissionStatus.denied,
        );
        final harness = await _Harness.create(system);

        await harness.controller.allow();
        expect(system.requestCount, 1);
        expect(system.openSettingsCount, 0);
        expect(harness.state.status, PushPermissionStatus.denied);

        await harness.controller.allow();
        expect(system.requestCount, 1);
        expect(system.openSettingsCount, 1);
        expect(harness.reportContexts, isEmpty);
      },
    );

    test('opens the system settings once the App asked', () async {
      final system = FakeNotificationPermissions(
        status: PushPermissionStatus.denied,
      );
      final harness = await _Harness.create(system, saved: {_askedKey: true});

      await harness.controller.allow();

      expect(system.requestCount, 0);
      expect(system.openSettingsCount, 1);
      expect(harness.state.isAsking, isFalse);
    });

    test('does nothing while they are allowed', () async {
      final system = FakeNotificationPermissions();
      final harness = await _Harness.create(system);

      await harness.controller.allow();

      expect(system.requestCount, 0);
      expect(system.openSettingsCount, 0);
    });

    test('a failure is reported and shown, not thrown', () async {
      final system = FakeNotificationPermissions(
        status: PushPermissionStatus.denied,
      )..failure = StateError('permission service unavailable');
      final harness = await _Harness.create(system);

      await harness.controller.allow();

      expect(harness.state.lastError, isA<StateError>());
      expect(harness.state.isAsking, isFalse);
      expect(harness.reportContexts, ['turning on notifications']);
    });
  });

  test('turning them off opens the system settings', () async {
    final system = FakeNotificationPermissions();
    final harness = await _Harness.create(system);

    await harness.controller.openSettings();

    expect(system.openSettingsCount, 1);
  });

  test('a return to the foreground reads the change made in the system '
      'settings', () async {
    final system = FakeNotificationPermissions(
      status: PushPermissionStatus.denied,
    );
    final harness = await _Harness.create(system, saved: {_askedKey: true});
    await harness.controller.current();

    system.status = PushPermissionStatus.authorized;
    expect(await harness.controller.current(), PushPermissionStatus.denied);

    await harness.controller.refresh();
    expect(harness.state.allowsNotifications, isTrue);
  });

  test(
    'a device without the permission asks nothing and blocks nothing',
    () async {
      final system = FakeNotificationPermissions(
        status: PushPermissionStatus.denied,
        supported: false,
      );
      final harness = await _Harness.create(system);

      await harness.controller.askOnFirstStart();
      await harness.controller.allow();
      await harness.controller.current();

      expect(system.readCount, 0);
      expect(system.requestCount, 0);
      expect(system.openSettingsCount, 0);
      expect(harness.state.blocksNotifications, isFalse);
    },
  );
}

class _Harness {
  _Harness(this.container, this.preferences, this.reporter) {
    container.listen(
      notificationPermissionProvider.select((state) => state.status),
      (_, status) => states.add(status),
    );
  }

  static Future<_Harness> create(
    SystemNotificationPermissionService system, {
    Map<String, Object> saved = const {},
  }) async {
    SharedPreferences.setMockInitialValues(saved);
    final preferences = await SharedPreferences.getInstance();
    final reporter = LocalAppErrorReporter(logToConsole: false);
    final container = ProviderContainer.test(
      overrides: [
        sharedPreferencesProvider.overrideWithValue(preferences),
        appErrorReporterProvider.overrideWithValue(reporter),
        systemNotificationPermissionServiceProvider.overrideWithValue(system),
      ],
    );
    return _Harness(container, preferences, reporter);
  }

  final ProviderContainer container;
  final SharedPreferences preferences;
  final LocalAppErrorReporter reporter;
  final states = <PushPermissionStatus?>[];

  NotificationPermissionController get controller =>
      container.read(notificationPermissionProvider.notifier);

  NotificationPermissionState get state =>
      container.read(notificationPermissionProvider);

  List<String?> get reportContexts =>
      reporter.recentReports.map((report) => report.context).toList();
}

/// Not allowed, and its prompt stays up until the test answers it.
class _PromptingPermissions implements SystemNotificationPermissionService {
  var _status = PushPermissionStatus.denied;
  Completer<PushPermissionStatus>? _prompt;

  bool get prompting => _prompt != null;

  void answer(PushPermissionStatus status) {
    _status = status;
    _prompt!.complete(status);
  }

  @override
  bool get isSupported => true;

  @override
  Future<PushPermissionStatus> currentStatus() async => _status;

  @override
  Future<PushPermissionStatus> requestStatus() =>
      (_prompt = Completer<PushPermissionStatus>()).future;

  @override
  Future<void> openSettings() async {}
}
