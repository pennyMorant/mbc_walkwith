import '../../../core/api/api_error.dart';
import '../../../core/identity/member_session_repository.dart';
import '../domain/life_post.dart';
import 'dto/life_post_dto.dart';

/// The backend's answer that a post does not exist: its cached copy goes.
bool isAuthoritativeLifePostMiss(ApiError error) {
  return error.isNotFound ||
      error.hasCode(const {'event_not_found', 'life_post_not_found'});
}

/// Whether [session] may see a cached [post] when the backend did not answer.
bool isCachedLifePostVisible(LifePostDto? post, MemberSession? session) {
  if (post == null || post.status != LifePostStatus.published) {
    return false;
  }
  return switch (post.visibility) {
    VisibilityLevel.public => true,
    VisibilityLevel.members => session != null,
    VisibilityLevel.group || VisibilityLevel.private => false,
  };
}
