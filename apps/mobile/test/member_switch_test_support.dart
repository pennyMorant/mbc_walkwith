import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mbc_walkwith/core/api/api_error.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';

import 'member_session_test_support.dart';

/// Member A signs out and member B signs in on one device. Member A's reads
/// answer at once; member B's wait for [gate], so a test can look at the
/// screen while they load, and after they fail or answer.
class MemberSwitch {
  MemberSwitch({this.screenCloses = false});

  /// Whether the screen under test closes before member A signs out and
  /// opens again for member B. Then nothing reloads member A's data for the
  /// guest, and what it keeps while loading for member B is member A's.
  /// Otherwise it reloads for the guest and keeps the guest's "nothing".
  final bool screenCloses;

  MemberSession? _current = memberSwitchA;
  final _screenOpen = ValueNotifier(true);

  /// Member B's reads answer once this completes; an error fails them.
  final gate = Completer<void>();

  /// What member B asked for so far.
  final memberBRequests = <String>[];

  Override get sessionOverride => memberSessionOverrideWith(() => _current);

  /// [screen] inside a page that can close it.
  Widget page(Widget screen) {
    return Scaffold(
      body: ValueListenableBuilder(
        valueListenable: _screenOpen,
        builder: (context, open, _) => open ? screen : const SizedBox(),
      ),
    );
  }

  /// Member A signs out, then member B signs in.
  Future<void> toMemberB(WidgetTester tester) async {
    final container = ProviderScope.containerOf(
      tester.element(find.byType(Scaffold).first),
    );
    if (screenCloses) {
      _screenOpen.value = false;
      await _pumpFrames(tester);
    }
    for (final session in [null, memberSwitchB]) {
      _current = session;
      container.invalidate(memberSessionProvider);
      await _pumpFrames(tester);
    }
    _screenOpen.value = true;
    await _pumpFrames(tester);
  }

  /// Enough frames for the session and what waits on it to settle; loading
  /// screens animate, so they never settle on their own.
  Future<void> _pumpFrames(WidgetTester tester) async {
    for (var frame = 0; frame < 5; frame++) {
      await tester.pump(const Duration(milliseconds: 50));
    }
  }

  /// [forMemberA] for member A; for member B, [forMemberB] once [gate]
  /// opens. A guest has no membership: [forMemberB] at once.
  Future<T> answer<T>(
    MemberSession? session,
    String request, {
    required T forMemberA,
    required T forMemberB,
  }) async {
    if (session == null) {
      return forMemberB;
    }
    if (session.member.id == memberSwitchA.member.id) {
      return forMemberA;
    }
    memberBRequests.add(request);
    await gate.future;
    return forMemberB;
  }
}

/// A request that got no answer.
const memberSwitchOffline = ApiError(
  message: 'offline',
  code: ApiError.networkRequestFailedCode,
);

final memberSwitchA = _member('member-a', 'a@example.com');
final memberSwitchB = _member('member-b', 'b@example.com');

MemberSession _member(String id, String email) => MemberSession(
  accessToken: 'token-$id',
  member: MemberProfile(
    id: id,
    email: email,
    displayName: id,
    roles: const [MemberRole.member],
    appLocale: 'en',
    fellowshipGroupId: null,
    notificationSettings: MemberNotificationSettings.defaults,
  ),
);
