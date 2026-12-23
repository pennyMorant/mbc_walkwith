/// `notificationTypeSchema` in `packages/api_contracts`: the business event a
/// notification announces. The App builds the screen a notification opens
/// from its type and the ids in its data (see `notification_route.dart`).
enum NotificationType {
  sermonPublished,
  lifePostPublished,
  weeklyBulletinPublished,
  prayerUpdatePublished,
}
