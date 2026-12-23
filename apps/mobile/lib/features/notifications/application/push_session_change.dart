import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/member_session_repository.dart';

/// Whether [next] is the same settled session [previous] was, for example
/// after a profile update, so the push registration has nothing to follow.
///
/// A restore that failed or was still loading settled no one, so whatever
/// it settles into next needs a registration, even a guest after a failed
/// restore, though neither carries a token.
bool keepsSettledSession(
  AsyncValue<MemberSession?>? previous,
  AsyncValue<MemberSession?> next,
) {
  return previous != null &&
      _isSettled(previous) &&
      _isSettled(next) &&
      previous.value?.accessToken == next.value?.accessToken;
}

bool _isSettled(AsyncValue<MemberSession?> session) =>
    !session.isLoading && !session.hasError;
