import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/diagnostics/app_error_reporter.dart';
import 'package:mbc_walkwith/core/storage/shared_preferences_provider.dart';
import 'package:mbc_walkwith/features/notifications/application/notification_permission_controller.dart';
import 'package:mbc_walkwith/features/notifications/application/push_notifications_controller.dart';
import 'package:mbc_walkwith/features/notifications/data/system_notification_permission_service.dart';
import 'package:mbc_walkwith/features/notifications/domain/push_device.dart';
import 'package:mbc_walkwith/features/notifications/presentation/widgets/notification_permission_switch.dart';
import 'package:mbc_walkwith/l10n/app_localizations.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'notification_permission_test_support.dart';

const _actionError =
    'Notification settings could not be updated. Please try again.';

/// The switch of the Mine settings and the notification center.
void main() {
  testWidgets('turning it on asks while the App never asked, then opens the '
      'system settings', (tester) async {
    final system = FakeNotificationPermissions(
      status: PushPermissionStatus.denied,
    );
    await _pump(tester, system);
    expect(_switchValue(tester), isFalse);

    await tester.tap(find.byType(Switch));
    await tester.pumpAndSettle();
    expect(system.requestCount, 1);
    expect(system.openSettingsCount, 0);

    // The person said no; the system no longer asks.
    await tester.tap(find.byType(Switch));
    await tester.pumpAndSettle();
    expect(system.requestCount, 1);
    expect(system.openSettingsCount, 1);
    expect(find.text(_actionError), findsNothing);
  });

  testWidgets('turning it on shows the answer to the prompt', (tester) async {
    final system = FakeNotificationPermissions(
      status: PushPermissionStatus.denied,
      afterRequest: PushPermissionStatus.authorized,
    );
    await _pump(tester, system);

    await tester.tap(find.byType(Switch));
    await tester.pumpAndSettle();

    expect(_switchValue(tester), isTrue);
  });

  testWidgets('turning it off opens the system settings', (tester) async {
    final system = FakeNotificationPermissions();
    await _pump(tester, system);
    expect(_switchValue(tester), isTrue);

    await tester.tap(find.byType(Switch));
    await tester.pumpAndSettle();

    expect(system.requestCount, 0);
    expect(system.openSettingsCount, 1);
  });

  testWidgets('notifications turned off in the system settings show off on '
      'the return to the App', (tester) async {
    final system = FakeNotificationPermissions();
    await _pump(tester, system);
    expect(_switchValue(tester), isTrue);

    system.status = PushPermissionStatus.denied;
    await ProviderScope.containerOf(
      tester.element(find.byType(NotificationPermissionSwitch)),
    ).read(notificationPermissionProvider.notifier).refresh();
    await tester.pumpAndSettle();

    expect(_switchValue(tester), isFalse);
    expect(
      find.text(
        'Notifications are off. Turn this on to request system permission.',
      ),
      findsOneWidget,
    );
  });

  testWidgets('a failure shows a message, not the implementation error', (
    tester,
  ) async {
    final system = FakeNotificationPermissions(
      status: PushPermissionStatus.denied,
    );
    await _pump(tester, system);
    system.requestFailure = StateError('permission service unavailable');

    await tester.tap(find.byType(Switch));
    await tester.pumpAndSettle();

    expect(find.text(_actionError), findsOneWidget);
    expect(find.textContaining('permission service unavailable'), findsNothing);
  });

  testWidgets('a failed push registration shows the same message', (
    tester,
  ) async {
    await _pump(
      tester,
      FakeNotificationPermissions(),
      push: PushNotificationsState.initial.copyWith(
        lastError: StateError('registration bug'),
      ),
    );

    expect(find.text(_actionError), findsOneWidget);
    expect(find.textContaining('registration bug'), findsNothing);
  });
}

Future<void> _pump(
  WidgetTester tester,
  SystemNotificationPermissionService system, {
  PushNotificationsState push = PushNotificationsState.initial,
}) async {
  SharedPreferences.setMockInitialValues({});
  final preferences = await SharedPreferences.getInstance();
  final container = ProviderContainer.test(
    overrides: [
      sharedPreferencesProvider.overrideWithValue(preferences),
      appErrorReporterProvider.overrideWithValue(
        LocalAppErrorReporter(logToConsole: false),
      ),
      systemNotificationPermissionServiceProvider.overrideWithValue(system),
      pushNotificationsControllerProvider.overrideWith(() => _Push(push)),
    ],
  );
  // The App reads it at start.
  await container.read(notificationPermissionProvider.notifier).current();
  await tester.pumpWidget(
    UncontrolledProviderScope(
      container: container,
      child: MaterialApp(
        locale: const Locale('en'),
        localizationsDelegates: AppLocalizations.localizationsDelegates,
        supportedLocales: AppLocalizations.supportedLocales,
        home: const Scaffold(body: NotificationPermissionSwitch()),
      ),
    ),
  );
}

bool _switchValue(WidgetTester tester) =>
    tester.widget<Switch>(find.byType(Switch)).value;

class _Push extends PushNotificationsController {
  _Push(this._initial);

  final PushNotificationsState _initial;

  @override
  PushNotificationsState build() => _initial;
}
