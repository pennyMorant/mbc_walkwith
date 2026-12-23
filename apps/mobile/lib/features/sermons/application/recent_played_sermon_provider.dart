import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/local_account_key.dart';
import '../data/sermon_progress_repository.dart';

final recentPlayedSermonIdProvider =
    NotifierProvider<RecentPlayedSermonIdNotifier, String?>(
      RecentPlayedSermonIdNotifier.new,
    );

/// The sermon the current account last started playing; it follows the
/// account when the member signs in or out.
class RecentPlayedSermonIdNotifier extends Notifier<String?> {
  @override
  String? build() {
    // None while a sign-in or sign-out loads, not the previous account's.
    final accountKey = settledAccountKey(ref.watch(localAccountKeyProvider));
    if (accountKey == null) {
      return null;
    }
    return ref
        .watch(sermonProgressRepositoryProvider)
        .recentPlayedSermonId(accountKey);
  }

  void setCurrent(String sermonId) {
    state = sermonId;
  }
}
