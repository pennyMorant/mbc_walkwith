import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Reading a provider whose data belongs to the signed-in member: it watches
/// `currentMemberProvider`, directly or through another provider.
///
/// Riverpod keeps a provider's last value while it rebuilds and after a
/// rebuild fails. When the rebuild comes from a dependency change (a
/// *reload*), the member may have changed: after one member signs out and
/// another signs in, the value kept is the previous member's. A refresh
/// (`ref.invalidate` or `ref.refresh`, as actions and pull-to-refresh do)
/// keeps the member, so its last value is still theirs.
extension MemberScopedAsyncValue<T> on AsyncValue<T> {
  /// The value while it is known to be the current member's, otherwise null:
  /// not loaded yet, reloading after the member changed, or failed. A member
  /// never sees another member's data, and a screen shows "unknown" rather
  /// than "none" for null.
  T? get memberValue => isReloading || hasError ? null : value;
}
