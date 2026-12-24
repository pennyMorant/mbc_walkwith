import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../providers/shown_content.dart';
import 'current_member.dart';
import 'local_account_key.dart';
import 'member_session_models.dart';

/// A value loaded for one account: [accountKey] is the account partition
/// ([localAccountKeyFor]) of whoever used the App when it loaded, a guest
/// included.
///
/// Riverpod keeps a provider's last value while it loads again and after
/// that load fails, whether it loads again for the same account (pull to
/// refresh, a new App language, a new token) or for another one (one member
/// signs out and another signs in). Its state cannot tell the two apart; the
/// tag can, so a refresh that fails keeps showing the member their own data
/// and a new account never sees the previous one's.
final class MemberScoped<T> {
  const MemberScoped(this.accountKey, this.value);

  final String accountKey;
  final T value;
}

/// Loads [load] for the member using the App now, or for a guest (null),
/// and tags the result with their account. Like every member read it waits
/// for session restore and fails with it ([currentMemberProvider]). It
/// watches the member before its first `await`, so `autoDispose` providers
/// can return it directly.
Future<MemberScoped<T>> loadForCurrentMember<T>(
  Ref ref,
  Future<T> Function(MemberSession? session) load,
) async {
  final session = await ref.watch(currentMemberProvider.future);
  return MemberScoped(
    localAccountKeyFor(session?.member.id),
    await load(session),
  );
}

/// Reading a member-scoped provider. [account] is `localAccountKeyProvider`'s
/// state: only a value tagged with the account settled there counts, so
/// while that account loads or failed (session restore), no one's value
/// shows.
extension MemberScopedAsyncValue<T> on AsyncValue<MemberScoped<T>> {
  /// This state as a screen of [account] shows it ([shownContent]): the
  /// value loaded for [account] whenever there is one (through a reload, a
  /// refresh and a failed refresh), otherwise the error once loading gave
  /// up, otherwise loading.
  AsyncValue<T> memberStateFor(AsyncValue<String> account) {
    final key = settledAccountKey(account);
    final scoped = value;
    return shownContent(
      this,
      key != null && scoped != null && scoped.accountKey == key
          ? (scoped.value,)
          : null,
    );
  }
}

extension MemberScopedValue<T extends Object> on AsyncValue<MemberScoped<T>> {
  /// The value loaded for [account] (see [MemberScopedAsyncValue]), or null
  /// when there is none: not loaded yet, still another account's, or
  /// failed without one. Null means unknown, never "none".
  T? memberValueFor(AsyncValue<String> account) =>
      memberStateFor(account).value;
}
