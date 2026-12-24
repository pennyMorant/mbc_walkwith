import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:mbc_walkwith/core/identity/member_scoped_value.dart';
import 'package:mbc_walkwith/core/identity/member_session_repository.dart';

/// Pins the member session to [session] without restoring from storage or
/// listening for rejected tokens.
Override memberSessionOverride(MemberSession? session) {
  return memberSessionOverrideWith(() => session);
}

/// Resolves the member session from [resolve] on every build, so a test can
/// switch accounts by changing what [resolve] returns and invalidating
/// `memberSessionProvider`.
Override memberSessionOverrideWith(
  FutureOr<MemberSession?> Function() resolve,
) {
  return memberSessionProvider.overrideWith(
    () => _ResolvedMemberSessionNotifier(resolve),
  );
}

class _ResolvedMemberSessionNotifier extends MemberSessionNotifier {
  _ResolvedMemberSessionNotifier(this._resolve);

  final FutureOr<MemberSession?> Function() _resolve;

  @override
  FutureOr<MemberSession?> build() => _resolve();
}

/// Restores the session from a future the test controls, so a test can hold
/// startup with a pending restore, then switch accounts with [adopt].
class ControlledMemberSessionNotifier extends MemberSessionNotifier {
  ControlledMemberSessionNotifier(this._restore);

  final Future<MemberSession?> _restore;

  @override
  FutureOr<MemberSession?> build() => _restore;

  void adopt(MemberSession? session) => state = AsyncData(session);
}

/// An override answer for a member-scoped provider: [value] loaded for
/// whoever uses the App, tagged with their account as the real provider
/// tags it (`loadForCurrentMember`).
Future<MemberScoped<T>> loadedForCurrentMember<T>(Ref ref, T value) =>
    loadForCurrentMember(ref, (_) async => value);
