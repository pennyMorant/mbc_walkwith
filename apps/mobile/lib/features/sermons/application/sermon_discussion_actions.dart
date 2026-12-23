import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/external_user_identity_repository.dart';
import '../../../core/identity/member_session_repository.dart';
import '../data/sermon_discussion_guide_repository.dart';

final sermonDiscussionActionsProvider = Provider<SermonDiscussionActions>(
  (ref) => SermonDiscussionActions(ref),
);

/// Private responses to a sermon discussion guide, from members or guests.
class SermonDiscussionActions {
  const SermonDiscussionActions(this._ref);

  final Ref _ref;

  Future<void> submitResponse({
    required String guideId,
    required String content,
  }) async {
    final session = await _ref.read(memberSessionProvider.future);
    final externalUserId = await _ref.read(externalUserIdProvider.future);
    await _ref
        .read(sermonDiscussionGuideRepositoryProvider)
        .createResponse(
          guideId: guideId,
          identity: SermonDiscussionIdentity(
            session: session,
            externalUserId: externalUserId,
          ),
          content: content,
        );
  }
}
