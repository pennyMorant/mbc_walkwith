import type { ContentLocale } from "@mbc/api-contracts";

import type { ContentLocalizationService } from "../content-localization/content-localization.service.js";
import type { NotificationDeliveryRepository } from "./notification-delivery.repository.js";
import type { NotificationInboxService } from "./notification-inbox.service.js";
import {
  notificationPayloadForLocale,
  withLocale,
  type NotificationIntent
} from "./notification_intent_copy.js";
import {
  contentLocaleForDevice,
  groupTargetsByLocale,
  preferredLocalesByMember
} from "./notification_target_locales.js";
import type { PushMessage } from "./push.provider.js";
import type { PushRepository } from "./push.repository.js";

/**
 * How long a queued delivery task waits for the send that follows its
 * change's commit before the retry scheduler may claim it.
 */
export const queuedDeliveryGraceMs = 60_000;

/**
 * What an outbox reads and writes. Bound to a change's transaction, the
 * intent's messages, member items and delivery tasks commit or roll back with
 * the change and its audit row.
 */
export type NotificationOutboxStore = {
  targets: Pick<PushRepository, "listActiveTargets">;
  inbox: Pick<
    NotificationInboxService,
    "listEligibleMembers" | "createForPreference"
  >;
  deliveries: Pick<NotificationDeliveryRepository, "createOrGetTask">;
  localizations: Pick<ContentLocalizationService, "resolve">;
};

/**
 * Builds the notification a change's result announces, or null when it
 * announces none. The service builds it; the repository queues it in the
 * change's transaction.
 */
export type NotificationIntentBuilder<T> = (
  result: T
) => NotificationIntent | null;

/** Queues notification intents in the transaction of the change they announce. */
export type NotificationOutboxWriter = {
  queue(intent: NotificationIntent): Promise<void>;
};

/**
 * Writes a notification intent where its change is written (the outbox):
 * each locale's inbox message, the eligible members' inbox items in the
 * locale of their inbox, and a queued delivery task per locale with devices
 * (one for each locale when no device is targeted). Nothing is sent here.
 * After the change commits, NotificationService.deliverQueued sends the
 * queued tasks; a task it does not send is claimed by the retry scheduler
 * once queuedDeliveryGraceMs passed. Every message and task is keyed by
 * `{dedupeKey}:{locale}`, so queuing an event again adds no second task.
 */
export class NotificationOutbox implements NotificationOutboxWriter {
  constructor(private readonly store: NotificationOutboxStore) {}

  async queue(intent: NotificationIntent, now = new Date()): Promise<void> {
    const targets = await this.store.targets.listActiveTargets({
      audience: intent.audience,
      preference: intent.preference,
      userIds: intent.recipientUserIds ?? []
    });
    const groups = groupTargetsByLocale(targets);
    const memberLocales = preferredLocalesByMember(targets);
    const eligibleMembers = await this.store.inbox.listEligibleMembers(
      intent.preference,
      intent.recipientUserIds
    );
    const inboxUserIdsByLocale = new Map<ContentLocale, string[]>();
    for (const member of eligibleMembers) {
      const locale =
        memberLocales.get(member.userId) ??
        contentLocaleForDevice(member.appLocale);
      inboxUserIdsByLocale.set(locale, [
        ...(inboxUserIdsByLocale.get(locale) ?? []),
        member.userId
      ]);
    }
    const locales = new Set<ContentLocale>([
      ...groups.keys(),
      ...inboxUserIdsByLocale.keys()
    ]);
    // Every locale's inbox items are written with the tasks: a member's
    // device in another locale than the member's inbox names that item too.
    for (const locale of locales) {
      const payload = await this.payload(intent, locale);
      const dedupeKey = `${intent.dedupeKey}:${locale}`;
      const { message } = await this.store.inbox.createForPreference({
        type: intent.type,
        title: payload.title,
        body: payload.body,
        audience: intent.audience,
        route: intent.route ?? null,
        data: intent.data ?? {},
        sourceType: intent.sourceType,
        sourceId: intent.sourceId,
        dedupeKey,
        preference: intent.preference,
        userIds: inboxUserIdsByLocale.get(locale) ?? []
      });
      const group = groups.get(locale) ?? [];
      if (group.length === 0 && targets.length > 0) {
        continue;
      }
      await this.store.deliveries.createOrGetTask({
        messageId: message.id,
        type: intent.type,
        channel: "push",
        dedupeKey,
        audience: intent.audience,
        preferenceKey: intent.preference,
        recipientUserIds: intent.recipientUserIds ?? [],
        payload,
        recipientCount: group.length,
        deviceIds: group.map((target) => target.device.id),
        nextAttemptAt: new Date(now.getTime() + queuedDeliveryGraceMs)
      });
    }
  }

  private async payload(
    intent: NotificationIntent,
    locale: ContentLocale
  ): Promise<PushMessage> {
    if (
      intent.customCopy ||
      !intent.sourceVersion ||
      !isLocalizedResource(intent.sourceType)
    ) {
      return notificationPayloadForLocale(intent, locale);
    }
    const localized = await this.store.localizations.resolve(
      intent.sourceType,
      intent.sourceId,
      locale,
      intent.sourceVersion
    );
    return localized
      ? withLocale(intent, locale, localized.fields)
      : notificationPayloadForLocale(intent, locale);
  }
}

function isLocalizedResource(value: string): value is "life_post" | "sermon" {
  return value === "life_post" || value === "sermon";
}
