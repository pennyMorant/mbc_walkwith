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
final localAccountKeyProvider = FutureProvider<String>((ref) async {
  final memberId = await ref.watch(
    memberSessionProvider.selectAsync((session) => session?.member.id),
  );
  return localAccountKeyFor(memberId);
});
