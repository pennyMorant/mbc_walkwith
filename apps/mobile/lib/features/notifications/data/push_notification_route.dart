String? routeFromPushData(Map<String, String> data) {
  final route = data['route'];
  if (route != null && route.trim().startsWith('/')) {
    return route.trim();
  }
  if (data['type'] == 'life_post_published') {
    final postId = data['lifePostId'] ?? data['targetId'];
    if (postId != null && postId.trim().isNotEmpty) {
      return '/life/posts/${_routePathSegment(postId)}';
    }
  }
  if (data['type'] == 'weekly_bulletin_published') {
    final postId = data['lifePostId'] ?? data['targetId'];
    if (postId != null && postId.trim().isNotEmpty) {
      return '/life/posts/${_routePathSegment(postId)}';
    }
    return '/life';
  }
  if (data['type'] == 'prayer_update_published') {
    return '/life';
  }
  if (data['type'] == 'sermon_published') {
    final sermonId = data['sermonId'];
    if (sermonId != null && sermonId.trim().isNotEmpty) {
      return '/sermons/${_routePathSegment(sermonId)}';
    }
    return '/sermons';
  }
  return null;
}

String _routePathSegment(String value) {
  return Uri.encodeComponent(value.trim());
}
