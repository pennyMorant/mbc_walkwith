import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'member_session_notifier.dart';

/// Partition key for data kept on this device for whoever uses the App:
/// guests share one partition and each member has their own, so reading
/// progress, bookmarks, notes and playback positions never carry over when
/// someone else signs in.
String localAccountKeyFor(String? memberId) {
  return memberId == null ? 'guest' : 'member:$memberId';
}

/// Changes only when the signed-in member changes, not on profile updates.
///
/// A read in the same synchronous turn as a sign-in or sign-out still sees
/// the previous account's key, as `currentMemberProvider` and
/// `currentIdentityProvider` do; after a microtask all of them see the new
/// account. Code that reacts to a session change derives the key from the
/// new session instead. `CurrentIdentity.accountKey` uses the same
/// [localAccountKeyFor].
final localAccountKeyProvider = FutureProvider<String>((ref) async {
  final memberId = await ref.watch(
    memberSessionProvider.selectAsync((session) => session?.member.id),
  );
  return localAccountKeyFor(memberId);
});

/// The account using the App now, or null while [localAccountKeyProvider]
/// is loading or failed.
///
/// During a sign-in or sign-out reload the provider still carries the
/// previous account's key as its value, but that account is no longer the
/// one using the App. Synchronous readers that must not show or act on
/// another account's local data use this instead of `.value`; async code
/// awaits `localAccountKeyProvider.future`.
String? settledAccountKey(AsyncValue<String> account) {
  return account.isLoading || account.hasError ? null : account.value;
}
