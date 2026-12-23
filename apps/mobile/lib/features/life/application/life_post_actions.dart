import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../member_auth/data/member_session_repository.dart';
import '../data/life_repository.dart';
import '../domain/life_post.dart';

final lifePostActionsProvider = Provider<LifePostActions>(
  (ref) => LifePostActions(ref),
);

/// Member intents on a Life post. Each action sends the request and then
/// refreshes every visible projection of the post, even if the screen that
/// started it has already closed.
class LifePostActions {
  const LifePostActions(this._ref);

  final Ref _ref;

  LifeRepository get _repository => _ref.read(lifeRepositoryProvider);

  Future<LifePost> markRead(LifePost post, MemberSession session) {
    return _refreshAfter(_repository.markLifePostRead(post.id, session));
  }

  Future<LifePost> registerForEvent(
    String postId,
    MemberSession session, {
    required int partySize,
    String? note,
  }) {
    return _refreshAfter(
      _repository.registerForEvent(
        postId,
        session,
        partySize: partySize,
        note: note,
      ),
    );
  }

  Future<LifePost> updateEventRegistration(
    String postId,
    MemberSession session, {
    required int partySize,
    String? note,
  }) {
    return _refreshAfter(
      _repository.updateEventRegistration(
        postId,
        session,
        partySize: partySize,
        note: note,
      ),
    );
  }

  Future<LifePost> cancelEventRegistration(
    String postId,
    MemberSession session,
  ) {
    return _refreshAfter(_repository.cancelEventRegistration(postId, session));
  }

  Future<LifePost> checkInWithCode(String code, MemberSession session) {
    return _refreshAfter(
      _repository.checkInEventRegistrationWithCode(code, session),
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

  Future<LifePost> _refreshAfter(Future<LifePost> request) async {
    final post = await request;
    refreshProjections(postId: post.id);
    return post;
  }
}
