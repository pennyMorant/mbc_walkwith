import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'current_member.dart';
import 'external_user_identity_repository.dart';
import 'local_account_key.dart';
import 'member_session_models.dart';

/// Who is using the App, for features that also identify guests by this
/// device: reading plans, church verse notes, sermon progress, sermon
/// discussion responses and newcomer submissions.
///
/// Built from [currentMemberProvider] and [externalUserIdProvider], so it
/// changes only on sign-in, sign-out or an account switch.
final currentIdentityProvider = FutureProvider<CurrentIdentity>((ref) async {
  final session = await ref.watch(currentMemberProvider.future);
  final externalUserId = await ref.watch(externalUserIdProvider.future);
  return CurrentIdentity(externalUserId: externalUserId, session: session);
});

/// A guest or member together with this installation's external user id.
///
/// Two identities are equal when they send the same credentials and keep
/// local data in the same account partition.
class CurrentIdentity {
  const CurrentIdentity({required this.externalUserId, this.session});

  /// This installation's `ext_` id, sent as `X-External-User-Id`.
  final String externalUserId;

  /// The signed-in member, or `null` for a guest. Its profile may be older
  /// than `memberSessionProvider`'s; use it for credentials only.
  final MemberSession? session;

  /// The device data partition, as [localAccountKeyFor] builds it.
  String get accountKey => localAccountKeyFor(session?.member.id);

  String? get accessToken => session?.accessToken;

  @override
  bool operator ==(Object other) =>
      other is CurrentIdentity &&
      other.accountKey == accountKey &&
      other.externalUserId == externalUserId &&
      other.accessToken == accessToken;

  @override
  int get hashCode => Object.hash(accountKey, externalUserId, accessToken);
}
