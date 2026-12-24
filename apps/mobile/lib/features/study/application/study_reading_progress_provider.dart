import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/local_account_key.dart';
import '../../../core/identity/member_scoped_value.dart';
import '../../bible/application/study_annotation_providers.dart';
import '../../bible/domain/reading_progress_entry.dart';

/// Where the Study home continues reading in [translationId]: the account's
/// own reading progress ([readingProgressProvider], kept per account on this
/// device), tagged with the account it was read for. Both wait on the same
/// `localAccountKeyProvider`, so after a sign-in change they load again
/// together, and whatever invalidates [readingProgressProvider] (a refresh,
/// a reading position saved by the reader) reloads this too.
final studyReadingProgressProvider = FutureProvider.autoDispose
    .family<MemberScoped<ReadingProgressEntry>, String>((
      ref,
      translationId,
    ) async {
      final accountKey = ref.watch(localAccountKeyProvider.future);
      final progress = ref.watch(readingProgressProvider(translationId).future);
      return MemberScoped(await accountKey, await progress);
    });
