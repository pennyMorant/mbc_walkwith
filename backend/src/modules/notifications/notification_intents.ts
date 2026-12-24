import type {
  LifePost,
  LifePostPublishNotification,
  PrayerRequest,
  Sermon
} from "@mbc/api-contracts";

import {
  hasCustomNotificationCopy,
  type NotificationIntent
} from "./notification_intent_copy.js";
import {
  audienceForLifePost,
  isWeeklyBulletinPost,
  lifePostPublishedMessage,
  prayerUpdatePublishedMessage,
  sermonPublishedMessage,
  weeklyBulletinPublishedMessage
} from "./notification_messages.js";

/**
 * The notification intents of business events. A change queues its intent in
 * its own transaction (the outbox, notification_outbox.ts); the intent's
 * dedupe key names its messages and delivery tasks, one per locale
 * (`{dedupeKey}:{locale}`), so the same event never queues or sends twice.
 */
export function sermonPublishedIntent(sermon: Sermon): NotificationIntent {
  const message = sermonPublishedMessage(sermon);
  return {
    type: message.type,
    title: message.title,
    body: message.body,
    route: message.route ?? null,
    data: message.data ?? {},
    audience: "public",
    sourceType: "sermon",
    sourceId: sermon.id,
    sourceVersion: sermon.revision,
    dedupeKey: sermonPublishedNotificationKey(sermon.id),
    preference: "sermonPublished"
  };
}

/**
 * A published Life post's intent: the weekly bulletin notification for
 * bulletin posts, the Life post notification for the others.
 */
export function lifePostPublishIntent(
  post: LifePost,
  notification: LifePostPublishNotification = { sourceLocale: "zh-Hans" }
): NotificationIntent {
  const weekly = isWeeklyBulletinPost(post);
  const message = weekly
    ? weeklyBulletinPublishedMessage(post, notification)
    : lifePostPublishedMessage(post, notification);
  return {
    type: message.type,
    title: message.title,
    body: message.body,
    route: message.route ?? null,
    data: message.data ?? {},
    audience: audienceForLifePost(post),
    sourceType: "life_post",
    sourceId: post.id,
    sourceVersion: post.revision,
    customCopy: hasCustomNotificationCopy(notification),
    notificationTranslations: notification.translations,
    dedupeKey: lifePostPublishNotificationKey(post),
    preference: weekly ? "weeklyBulletin" : "lifePostPublished"
  };
}

/** Generic copy only: a prayer's text never goes into a notification. */
export function prayerUpdatePublishedIntent(
  request: PrayerRequest & { visibility: "public" | "members" }
): NotificationIntent {
  const message = prayerUpdatePublishedMessage(request);
  return {
    type: message.type,
    title: message.title,
    body: message.body,
    route: message.route ?? null,
    data: message.data ?? {},
    audience: request.visibility,
    sourceType: "prayer_request",
    sourceId: request.id,
    dedupeKey: prayerUpdatePublishedNotificationKey(request.id),
    preference: "prayerUpdates"
  };
}

export function sermonPublishedNotificationKey(sermonId: string) {
  return `sermon_published:${sermonId}`;
}

export function lifePostPublishNotificationKey(post: Pick<LifePost, "id" | "type">) {
  return isWeeklyBulletinPost(post)
    ? `weekly_bulletin_published:${post.id}`
    : `life_post_published:${post.id}`;
}

export function prayerUpdatePublishedNotificationKey(requestId: string) {
  return `prayer_update_published:${requestId}`;
}
