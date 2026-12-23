import '../../../core/identity/member_session_repository.dart';
import 'dto/life_post_dto.dart';

/// Life posts as the backend last returned them to each signed-in member in
/// this App session, with that member's registration and read state. Kept in
/// memory only and keyed by member, so one member never sees another's state;
/// guests have no entries.
class LifeMemberPostCache {
  final Map<String, LifePostDto> _posts = {};

  void rememberAll(MemberSession? session, Iterable<LifePostDto> posts) {
    for (final post in posts) {
      remember(session, post);
    }
  }

  void remember(MemberSession? session, LifePostDto post) {
    if (session == null) {
      return;
    }
    _posts[_key(session, post.id)] = post;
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
