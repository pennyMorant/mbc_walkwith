import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/api/api_error.dart';
import '../../../core/identity/current_member.dart';
import '../../../core/identity/member_session_repository.dart';
import '../data/life_repository.dart';
import '../domain/event_registration_note.dart';
import '../domain/life_post.dart';

final lifePostActionsProvider = Provider<LifePostActions>(
  (ref) => LifePostActions(ref),
);

/// Member intents on a Life post. Each action resolves the signed-in member
/// when it runs (after session restore; [MemberSignInRequired] for a guest),
/// sends the request and then refreshes every visible projection of the
/// post, even if the screen that started it has already closed. A
/// registration change the backend refuses with `nextAction: refresh`
/// (registration full or closed, a registration changed by a leader) also
/// refreshes them, so the remaining spots and the member's status shown next
/// to the message are the backend's. So does `event_party_size_invalid`:
/// it asks to review the request, but the maximum it was checked against is
/// the post's, which an admin may have lowered since the post loaded. A
/// `retryable` failure (no answer, a gateway or server failure) may still
/// have taken effect, so the post's detail reloads and the member sees
/// whether it did before sending it again; offline it shows the member's
/// last copy. So does an answer the App cannot read ([FormatException], a
/// contract defect that is still thrown and reported): the backend may have
/// committed the change. Lists stay as they are until the next answer: one
/// of the member's own state (my registrations) has no offline copy and
/// would turn into an error. A note longer than the backend accepts
/// ([eventRegistrationNoteLimit]) throws [RequestTextTooLong] and sends
/// nothing.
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
  }) async {
    eventRegistrationNoteLimit.check(note);
    return _changeRegistration(
      postId,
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
  }) async {
    eventRegistrationNoteLimit.check(note);
    return _changeRegistration(
      postId,
      (session) => _repository.updateEventRegistration(
        postId,
        session,
        partySize: partySize,
        note: note,
      ),
    );
  }

  Future<LifePost> cancelEventRegistration(String postId) {
    return _changeRegistration(
      postId,
      (session) => _repository.cancelEventRegistration(postId, session),
    );
  }

  /// Only the backend knows which event a scanned code is for, so a refused
  /// scan refreshes every open post detail.
  Future<LifePost> checkInWithCode(String code) {
    return _changeRegistration(
      null,
      (session) => _repository.checkInEventRegistrationWithCode(code, session),
    );
  }

  /// Drops cached Life post lists, the latest bulletin and, when given, one
  /// post's detail so every surface reloads the server-owned state.
  void refreshProjections({String? postId}) {
    _ref.invalidate(lifePostListProvider);
    _ref.invalidate(latestLifeBulletinProvider);
    if (postId != null) {
      _ref.invalidate(lifePostByIdProvider(postId));
    }
  }

  Future<LifePost> _changeRegistration(
    String? postId,
    Future<LifePost> Function(MemberSession session) request,
  ) async {
    try {
      return await _asMember(request);
    } on ApiError catch (error) {
      final refused =
          error.nextAction == 'refresh' ||
          error.code == 'event_party_size_invalid';
      if (refused) {
        refreshProjections();
      }
      if (refused || error.retryable == true) {
        _reloadDetails(postId);
      }
      rethrow;
    } on FormatException {
      _reloadDetails(postId);
      rethrow;
    }
  }

  /// The post's detail, or every open detail when the post is unknown.
  void _reloadDetails(String? postId) {
    if (postId == null) {
      _ref.invalidate(lifePostByIdProvider);
    } else {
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
