import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/current_identity.dart';
import '../data/sermon_discussion_guide_repository.dart';
import '../domain/sermon_discussion_response_limit.dart';

final sermonDiscussionActionsProvider = Provider<SermonDiscussionActions>(
  (ref) => SermonDiscussionActions(ref),
);

/// Private responses to a sermon discussion guide, from members or guests.
class SermonDiscussionActions {
  const SermonDiscussionActions(this._ref);

  final Ref _ref;

  /// Sends [content] as a private response. Throws [RequestTextTooLong]
  /// for a response longer than the backend accepts, sending nothing.
  Future<void> submitResponse({
    required String guideId,
    required String content,
  }) async {
    sermonDiscussionResponseLimit.check(content);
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
