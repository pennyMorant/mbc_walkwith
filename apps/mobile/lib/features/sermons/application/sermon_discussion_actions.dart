import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/current_identity.dart';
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
    final identity = await _ref.read(currentIdentityProvider.future);
    await _ref
        .read(sermonDiscussionGuideRepositoryProvider)
        .createResponse(
          guideId: guideId,
          identity: SermonDiscussionIdentity(
            session: identity.session,
            externalUserId: identity.externalUserId,
          ),
          content: content,
        );
  }
}
