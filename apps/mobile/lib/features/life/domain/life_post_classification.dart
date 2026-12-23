import 'life_post.dart';

// Which Life sections a post belongs to. Sections follow the canonical
// [LifePost.type], never the localized title.

bool lifePostIsSundayMain(LifePost post) => post.type.isBulletin;

/// A post with registration enabled is always an event, whatever its type.
bool lifePostIsEventLike(LifePost post) {
  return post.registrationEnabled ||
      post.type == LifePostType.event ||
      post.type == LifePostType.fellowship;
}

bool lifePostIsGroupLike(LifePost post) => post.type == LifePostType.group;

bool lifePostIsCourseLike(LifePost post) => post.type == LifePostType.course;

bool lifePostIsServingLike(LifePost post) => post.type == LifePostType.serving;

bool lifePostIsPrayerLike(LifePost post) {
  return post.type == LifePostType.prayer || post.type == LifePostType.care;
}
