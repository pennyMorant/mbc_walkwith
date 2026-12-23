import '../../../core/identity/member_session_repository.dart';
import 'dto/life_post_dto.dart';

/// Life posts as the backend last returned them to each signed-in member in
/// this App session, with that member's registration and read state. Kept in
/// memory only and keyed by member, so one member never sees another's state;
/// guests have no entries.
///
/// A registration response (register, update, cancel, check-in) always
/// replaces the entry. Any other response (a list, detail or bulletin read,
/// or a read receipt) replaces it only if its request was sent after the last
/// registration response for that post arrived: a request still in flight
/// then may have been answered before the registration changed, and must not
/// bring back the state the member just changed.
class LifeMemberPostCache {
  final Map<String, LifePostDto> _posts = {};
  final Map<String, int> _registrationMarks = {};
  int _registrationCount = 0;

  /// Marks a request about to be sent; pass the mark to [remember] or
  /// [rememberAll] with its response.
  int markRequest() => _registrationCount;

  void rememberAll(
    MemberSession? session,
    Iterable<LifePostDto> posts, {
    required int sentAt,
  }) {
    for (final post in posts) {
      remember(session, post, sentAt: sentAt);
    }
  }

  void remember(
    MemberSession? session,
    LifePostDto post, {
    required int sentAt,
  }) {
    if (session == null) {
      return;
    }
    final key = _key(session, post.id);
    if ((_registrationMarks[key] ?? 0) > sentAt) {
      return;
    }
    _posts[key] = post;
  }

  void rememberRegistration(MemberSession? session, LifePostDto post) {
    if (session == null) {
      return;
    }
    final key = _key(session, post.id);
    _registrationCount += 1;
    _registrationMarks[key] = _registrationCount;
    _posts[key] = post;
  }

  LifePostDto? postFor(MemberSession? session, String postId) {
    if (session == null) {
      return null;
    }
    return _posts[_key(session, postId)];
  }

  void forget(MemberSession? session, String postId) {
    if (session == null) {
      return;
    }
    _posts.remove(_key(session, postId));
  }

  String _key(MemberSession session, String postId) =>
      '${session.member.id}:$postId';
}
