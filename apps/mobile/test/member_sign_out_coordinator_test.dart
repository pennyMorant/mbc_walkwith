import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';
import 'package:mbc_walkwith/features/member_auth/application/member_sign_out_coordinator.dart';
import 'package:mbc_walkwith/features/notifications/application/push_notifications_controller.dart';

void main() {
  test('revokes the device push token before ending the session', () async {
    final log = <String>[];
    final container = ProviderContainer.test(
      overrides: [
        memberSessionProvider.overrideWith(
          () => _RecordingSessionNotifier(log),
        ),
        pushNotificationsControllerProvider.overrideWith(
          () => _RecordingPushController(log),
        ),
      ],
    );

    await container.read(memberSignOutCoordinatorProvider).signOut();

    expect(log, ['revoke:member-token', 'signOut']);
    expect(container.read(memberSessionProvider).value, isNull);
  });

  test('guests skip device revocation', () async {
    final log = <String>[];
    final container = ProviderContainer.test(
      overrides: [
        memberSessionProvider.overrideWith(
          () => _RecordingSessionNotifier(log, session: null),
        ),
        pushNotificationsControllerProvider.overrideWith(
          () => _RecordingPushController(log),
        ),
      ],
    );

    await container.read(memberSignOutCoordinatorProvider).signOut();

    expect(log, ['signOut']);
  });
}

class _RecordingSessionNotifier extends MemberSessionNotifier {
  _RecordingSessionNotifier(this._log, {MemberSession? session = _session})
    : _initial = session;

  final List<String> _log;
  final MemberSession? _initial;

  @override
  FutureOr<MemberSession?> build() => _initial;

  @override
  Future<void> signOut() async {
    _log.add('signOut');
    state = const AsyncData(null);
  }
}

class _RecordingPushController extends PushNotificationsController {
  _RecordingPushController(this._log);

  final List<String> _log;

  @override
  PushNotificationsState build() => PushNotificationsState.initial;

  @override
  Future<void> signOutDevice(
    MemberSession session, {
    required Future<void> Function() endSession,
  }) async {
    _log.add('revoke:${session.accessToken}');
    await endSession();
  }
}

const _session = MemberSession(
  accessToken: 'member-token',
  member: MemberProfile(
    id: 'member-1',
    email: 'member@example.com',
    displayName: 'Member',
    roles: [MemberRole.member],
    appLocale: 'en',
    fellowshipGroupId: null,
    notificationSettings: MemberNotificationSettings.defaults,
  ),
);
