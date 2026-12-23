import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'member_session_models.dart';
import 'member_session_notifier.dart';

/// The signed-in member that member-scoped requests run as, or `null` for a
/// guest.
///
/// It resolves only once the stored session has been restored, so a member
/// is never fetched for as a guest while startup is still reading the
/// session, and a guest is fetched for once rather than again when restore
/// finishes. A stored session that secure storage cannot read becomes a guest
/// in the session owner; any other failed restore is an error here, never a
/// silent guest.
///
/// It changes only when the access token or the member changes: sign-in,
/// sign-out, switching accounts, or the backend ending the session. Profile
/// edits and the startup profile check keep it as it is, so member data is
/// not fetched again for them. The session it holds is the one adopted at the
/// last credentials change; widgets that show the profile read
/// [memberSessionProvider].
final currentMemberProvider = FutureProvider<MemberSession?>((ref) async {
  final credentials = await ref.watch(
    memberSessionProvider.selectAsync(_MemberCredentials.new),
  );
  return credentials.session;
});

/// Compares sessions by what member-scoped requests send: the access token
/// and the member id. It keeps the session it was made from, so
/// [currentMemberProvider] returns exactly the session whose credentials it
/// selected.
final class _MemberCredentials {
  const _MemberCredentials(this.session);

  final MemberSession? session;

  String? get _accessToken => session?.accessToken;
  String? get _memberId => session?.member.id;

  @override
  bool operator ==(Object other) =>
      other is _MemberCredentials &&
      other._accessToken == _accessToken &&
      other._memberId == _memberId;

  @override
  int get hashCode => Object.hash(_accessToken, _memberId);
}
