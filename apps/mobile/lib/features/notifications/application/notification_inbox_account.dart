import '../../../core/identity/local_account_key.dart';
import '../../../core/identity/member_session_repository.dart';

/// The account `NotificationInboxNotifier` shows, and which of its async
/// work still applies.
///
/// Each build of the inbox serves one account, so [open] starts a new scope:
/// syncs and mutations an earlier scope started no longer apply
/// ([isCurrent]), even while the next account is still loading.
class NotificationInboxAccount {
  static final guestKey = localAccountKeyFor(null);

  int _scope = 0;
  String? _key;

  /// Serves the account of a new build, unknown until [settle].
  void open() {
    _scope += 1;
    _key = null;
  }

  /// The scope work starts in; [isCurrent] says after each await whether it
  /// still applies.
  int get scope => _scope;

  bool isCurrent(int scope) => scope == _scope;

  /// The local account key of the account shown; null until the member
  /// session resolves, or when it failed to.
  String? get key => _key;

  void settle(String? key) => _key = key;

  /// A signed-in member, whose inbox is the backend's.
  bool get isMember => _key != null && _key != guestKey;

  /// [session] is still the account shown.
  bool shows(MemberSession? session) =>
      _key == localAccountKeyFor(session?.member.id);

  /// A push recorded for [accountKey] belongs in the inbox shown: the
  /// account's own, or one this device received as a guest.
  bool keeps(String accountKey) => accountKey == _key || accountKey == guestKey;
}
