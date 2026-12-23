import 'dart:async';

import 'package:flutter_riverpod/misc.dart';
import 'package:mbc_walkwith/features/member_auth/data/member_session_repository.dart';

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
