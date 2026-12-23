import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/identity/current_member.dart';
import '../../../core/identity/member_session_repository.dart';
import '../data/life_repository.dart';
import '../domain/life_post.dart';

final lifePostActionsProvider = Provider<LifePostActions>(
  (ref) => LifePostActions(ref),
);

/// Member intents on a Life post. Each action resolves the signed-in member
/// when it runs (after session restore; [MemberSignInRequired] for a guest),
/// sends the request and then refreshes every visible projection of the
/// post, even if the screen that started it has already closed.
class LifePostActions {
  const LifePostActions(this._ref);

  final Ref _ref;

  LifeRepository get _repository => _ref.read(lifeRepositoryProvider);

  Future<LifePost> markRead(LifePost post) {
    return _asMember(
      (session) => _repository.markLifePostRead(post.id, session),
    );
  }

  Future<LifePost> registerForEvent(
    String postId, {
    required int partySize,
    String? note,
  }) {
    return _asMember(
      (session) => _repository.registerForEvent(
        postId,
        session,
        partySize: partySize,
        note: note,
      ),
    );
  }

  Future<LifePost> updateEventRegistration(
    String postId, {
    required int partySize,
    String? note,
  }) {
    return _asMember(
      (session) => _repository.updateEventRegistration(
        postId,
        session,
        partySize: partySize,
        note: note,
      ),
    );
  }

  Future<LifePost> cancelEventRegistration(String postId) {
    return _asMember(
      (session) => _repository.cancelEventRegistration(postId, session),
    );
  }

  Future<LifePost> checkInWithCode(String code) {
    return _asMember(
      (session) => _repository.checkInEventRegistrationWithCode(code, session),
    );
  }

  /// Drops cached Life post lists, the latest bulletin and, when given, one
  /// post's detail so every surface reloads the server-owned state.
  void refreshProjections({String? postId}) {
    _ref.invalidate(lifePostsProvider);
    _ref.invalidate(lifePostListProvider);
    _ref.invalidate(latestLifeBulletinProvider);
    if (postId != null) {
      _ref.invalidate(lifePostByIdProvider(postId));
    }
  }

  Future<LifePost> _asMember(
    Future<LifePost> Function(MemberSession session) request,
  ) async {
    final post = await request(await requireCurrentMember(_ref));
    refreshProjections(postId: post.id);
    return post;
  }
}
