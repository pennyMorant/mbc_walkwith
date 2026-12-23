import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../../core/diagnostics/app_error_reporter.dart';
import '../../../core/diagnostics/unexpected_error_reporting.dart';
import '../../../core/storage/shared_preferences_provider.dart';
import '../data/system_notification_permission_service.dart';
import '../domain/push_device.dart';
import 'notification_permission_state.dart';

export 'notification_permission_state.dart';

final notificationPermissionProvider =
    NotifierProvider<
      NotificationPermissionController,
      NotificationPermissionState
    >(NotificationPermissionController.new);

/// The one owner of this App's notification permission. Push registration
/// and the reading plan reminder listen to it; the Mine switch, the
/// notification center and the reminder card change it through [allow] and
/// [openSettings], so a change on any of them reaches both.
///
/// The system only says whether it shows this App's notifications. The App
/// tells a permission it never asked for
/// ([PushPermissionStatus.notDetermined]), which [allow] asks for with the
/// system prompt, from one it asked for ([PushPermissionStatus.denied]),
/// which only the system settings change: the system shows its prompt once,
/// and the App does not send someone to the settings right after they
/// answered it.
///
/// The App asks by itself once per install, on the first start that finds
/// notifications not allowed ([askOnFirstStart]); after that only the
/// person's own [allow] asks. The permission changes only outside the App,
/// so `WalkWithApp` reads it again on each return to the foreground
/// ([refresh]) and everyone else uses that reading ([current]).
class NotificationPermissionController
    extends Notifier<NotificationPermissionState> {
  static const _askedKey = 'push_notification_permission_requested_once';

  Future<void>? _asking;
  Future<PushPermissionStatus>? _reading;

  /// Read in [build], so no failure after an await reads `ref`.
  late AppErrorReporter _reporter;

  SystemNotificationPermissionService get _system =>
      ref.read(systemNotificationPermissionServiceProvider);

  SharedPreferences get _preferences => ref.read(sharedPreferencesProvider);

  @override
  NotificationPermissionState build() {
    _reporter = ref.read(appErrorReporterProvider);
    return NotificationPermissionState(supported: _system.isSupported);
  }

  @override
  bool updateShouldNotify(
    NotificationPermissionState previous,
    NotificationPermissionState next,
  ) => previous != next;

  /// The status as last read, once an ask under way is answered; read now
  /// if it never was. Throws when the system cannot be read.
  Future<PushPermissionStatus> current() async {
    if (_asking case final asking?) {
      await asking;
    }
    return state.status ?? await _read();
  }

  /// [current], for callers that only wait for it: a failure is reported and
  /// kept in [NotificationPermissionState.lastError].
  Future<void> settle() => _reportingReadFailure(current);

  /// Reads the system again, for a return to the foreground. A failure is
  /// reported and kept in [NotificationPermissionState.lastError].
  Future<void> refresh() => _reportingReadFailure(_read);

  Future<void> _reportingReadFailure(
    Future<PushPermissionStatus> Function() read,
  ) async {
    try {
      await read();
    } catch (error, stack) {
      _fail(error, stack, 'reading notification permission');
    }
  }

  /// The App's own ask, once per install. It counts once the system
  /// answered, so a failed ask is tried again on the next start.
  Future<void> askOnFirstStart() async {
    if (!state.supported) {
      return;
    }
    if (_preferences.getBool(_askedKey) == true) {
      return refresh();
    }
    return _askOnce();
  }

  /// For "turn on" actions: the system prompt while the App never asked,
  /// otherwise the App's notification settings; the return to the App reads
  /// the permission again. A failure is reported and kept in
  /// [NotificationPermissionState.lastError].
  Future<void> allow() {
    return _act(() async {
      final status = await current();
      if (status.allowsNotifications) {
        return;
      }
      if (status == PushPermissionStatus.notDetermined) {
        return _askOnce();
      }
      await _system.openSettings();
    }, context: 'turning on notifications');
  }

  /// For turning notifications off, which only the system settings can.
  Future<void> openSettings() {
    return _act(_system.openSettings, context: 'opening notification settings');
  }

  Future<void> _act(
    Future<void> Function() action, {
    required String context,
  }) async {
    if (!state.supported || state.isAsking) {
      return;
    }
    state = state.copyWith(isAsking: true, clearError: true);
    try {
      await action();
    } catch (error, stack) {
      _fail(error, stack, context);
    } finally {
      if (ref.mounted) {
        state = state.copyWith(isAsking: false);
      }
    }
  }

  /// Shows the system prompt unless notifications are allowed already. Reads
  /// wait for the answer: one during the prompt finds them not allowed yet.
  Future<void> _askOnce() {
    return _asking ??= _ask()
        .then<void>(
          (_) {},
          onError: (Object error, StackTrace stack) =>
              _fail(error, stack, 'requesting notification permission'),
        )
        .whenComplete(() => _asking = null);
  }

  Future<void> _ask() async {
    final system = _system;
    final preferences = _preferences;
    var status = await system.currentStatus();
    if (!status.allowsNotifications) {
      status = await system.requestStatus();
    }
    await preferences.setBool(_askedKey, true);
    _publish(_meaning(status, asked: true));
  }

  Future<PushPermissionStatus> _read() async {
    if (_asking case final asking?) {
      await asking;
    }
    return _reading ??= _readSystem().whenComplete(() => _reading = null);
  }

  Future<PushPermissionStatus> _readSystem() async {
    if (!state.supported) {
      return _publish(PushPermissionStatus.notDetermined);
    }
    final asked = _preferences.getBool(_askedKey) == true;
    final status = await _system.currentStatus();
    return _publish(_meaning(status, asked: asked));
  }

  /// Not allowed before the App ever asked is not a refusal yet.
  PushPermissionStatus _meaning(
    PushPermissionStatus system, {
    required bool asked,
  }) {
    if (system.allowsNotifications) {
      return system;
    }
    return asked
        ? PushPermissionStatus.denied
        : PushPermissionStatus.notDetermined;
  }

  PushPermissionStatus _publish(PushPermissionStatus status) {
    if (ref.mounted) {
      state = state.copyWith(status: status, clearError: true);
    }
    return status;
  }

  void _fail(Object error, StackTrace stack, String context) {
    _reporter.reportUnlessExpected(error, stack, context: context);
    if (ref.mounted) {
      state = state.copyWith(lastError: error);
    }
  }
}
