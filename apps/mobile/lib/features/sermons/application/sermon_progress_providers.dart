import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/local_account_key.dart';
import '../../../core/identity/member_scoped_value.dart';
import '../data/sermon_progress_repository.dart';

/// The saved position in the account's own partition, tagged with that
/// account; it subscribes again after a sign-in change.
final sermonSavedPositionStreamProvider = StreamProvider.autoDispose
    .family<MemberScoped<Duration>, String>((ref, sermonId) async* {
      final repository = ref.watch(sermonProgressRepositoryProvider);
      final accountKey = await ref.watch(localAccountKeyProvider.future);
      yield* repository
          .watchSavedPosition(sermonId)
          .map((position) => MemberScoped(accountKey, position));
    });

final sermonSavedPositionProvider = Provider.autoDispose
    .family<Duration, String>((ref, sermonId) {
      return ref
              .watch(sermonSavedPositionStreamProvider(sermonId))
              .memberValueFor(ref.watch(localAccountKeyProvider)) ??
          Duration.zero;
    });
