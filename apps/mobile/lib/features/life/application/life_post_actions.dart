import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/api/api_error.dart';
import '../../../core/identity/current_member.dart';
import '../../../core/identity/member_session_repository.dart';
import '../data/life_repository.dart';
import '../domain/event_registration_note.dart';
import '../domain/life_post.dart';
import 'event_registration_already_exists.dart';
import 'life_post_providers.dart';
import 'my_event_registrations_provider.dart';

final lifePostActionsProvider = Provider<LifePostActions>(
  (ref) => LifePostActions(ref),
);

/// Member intents on a Life post. Each action resolves the signed-in member
/// when it runs (after session restore; [MemberSignInRequired] for a guest),
/// sends the request and then refreshes every visible projection of the
/// post, even if the screen that started it has already closed. A
/// registration change the backend refuses with `nextAction: refresh`
/// (registration full or closed, a maximum party size lowered since the post
/// loaded, a registration changed by a leader) also refreshes them, so the
/// remaining spots and the member's status shown next to the message are the
/// backend's; the backend, not the App, decides which refusals those are. A
/// repeat registration the backend refuses (`registration_already_exists`)
/// is thrown as [EventRegistrationAlreadyExists] with the post as it then
/// reloads, so the screen's copy follows the backend's registration. A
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

  /// Drops cached Life post lists, the member's event registrations, the
  /// latest bulletin and, when given, one post's detail so every surface
  /// reloads the server-owned state.
  void refreshProjections({String? postId}) {
    _ref.invalidate(lifePostListProvider);
    _ref.invalidate(myEventRegistrationsProvider);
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
    } on ApiError catch (error, stack) {
      final refused = error.asksToRefresh;
      if (refused) {
        refreshProjections();
      }
      if (refused || error.retryable == true) {
        _reloadDetails(postId);
      }
      if (postId != null &&
          error.code == EventRegistrationAlreadyExists.errorCode) {
        Error.throwWithStackTrace(
          EventRegistrationAlreadyExists(
            error,
            current: await _reloadedPost(postId),
          ),
          stack,
        );
      }
      rethrow;
    } on FormatException {
      _reloadDetails(postId);
      rethrow;
    }
  }

  /// The post as the backend now holds it, read again even when the refusal
  /// did not ask for it; null when it is gone or cannot be read.
  Future<LifePost?> _reloadedPost(String postId) async {
    try {
      final post = await _ref.refresh(lifePostByIdProvider(postId).future);
      return post.value;
    } catch (_) {
      // A failed reload is the detail's own failure, which shows on the
      // screen and is reported once by the provider observer; here it only
      // leaves the post unknown, which picks the copy without an action.
      return null;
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
