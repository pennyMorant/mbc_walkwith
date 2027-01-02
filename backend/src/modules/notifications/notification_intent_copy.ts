import type {
  ContentLocale,
  MemberNotificationSettings,
  NotificationAudience,
  NotificationType
} from "@mbc/api-contracts";

import { excerpt } from "../../shared/text/cut_text.js";
import { notificationBodyLength } from "./notification_messages.js";
import type { PushMessage } from "./push.provider.js";

/** A business event's notification, before it is localized per locale. */
export type NotificationIntent = {
  type: NotificationType;
  title: string;
  body: string;
  route: string | null;
  data: Record<string, string>;
  audience: NotificationAudience;
  sourceType: string;
  sourceId: string;
  sourceVersion?: number;
  customCopy?: boolean;
  notificationTranslations?:
    | Partial<
        Record<
          ContentLocale,
          { title?: string | undefined; body?: string | undefined }
        >
      >
    | undefined;
  dedupeKey: string;
  preference: keyof MemberNotificationSettings;
  recipientUserIds?: string[];
};

export function withLocale(
  input: NotificationIntent,
  locale: ContentLocale,
  fields: Record<string, string> = {}
): PushMessage {
  const title = notificationTitle(input, locale, fields);
  const body = notificationBody(input, fields);
  return {
    type: input.type,
    title,
    body,
    ...(input.route ? { route: input.route } : {}),
    data: input.data
  };
}

function sourcePayload(input: NotificationIntent): PushMessage {
  return {
    type: input.type,
    title: input.title,
    body: input.body,
    ...(input.route ? { route: input.route } : {}),
    data: input.data
  };
}

export function notificationPayloadForLocale(
  input: NotificationIntent,
  locale: ContentLocale
): PushMessage {
  const copy = input.notificationTranslations?.[locale];
  return {
    ...sourcePayload(input),
    title: copy?.title || notificationTitle(input, locale),
    body: copy?.body || (input.type === "prayer_update_published" ? labels[locale].prayerBody : input.body)
  };
}

export function hasCustomNotificationCopy(notification: {
  title?: string | undefined;
  body?: string | undefined;
  translations?: Partial<
    Record<
      ContentLocale,
      { title?: string | undefined; body?: string | undefined }
    >
  > | undefined;
}) {
  return (
    notification.title !== undefined ||
    notification.body !== undefined ||
    Object.values(notification.translations ?? {}).some(
      (copy) => copy.title !== undefined || copy.body !== undefined
    )
  );
}

/**
 * The title in the reader's language. The labels the backend writes itself
 * (`notification_messages.ts`) are never left in English for other readers,
 * whether or not the content has a translation; a title an admin wrote has
 * no such label and stays as written.
 */
function notificationTitle(input: NotificationIntent, locale: ContentLocale, fields: Record<string, string> = {}) {
  if (input.type === "prayer_update_published") return labels[locale].prayerTitle;
  const label = sourceLabels[input.type];
  if (!label) return input.title;
  const written = input.title.startsWith(label.prefix) ? input.title.slice(label.prefix.length).trim() : null;
  const title = fields.title ?? written;
  if (title === null) return input.title;
  return `${labels[locale][label.key]}${labels[locale].colon}${title}`;
}

function notificationBody(input: NotificationIntent, fields: Record<string, string>) {
  if (input.type === "sermon_published") return excerpt(fields.summary ?? fields.title ?? input.body, notificationBodyLength);
  if (input.type === "life_post_published") return excerpt(fields.body ?? fields.meta ?? input.body, notificationBodyLength);
  if (input.type === "weekly_bulletin_published") return excerpt(fields.meta ?? fields.body ?? input.body, notificationBodyLength);
  return input.body;
}

const sourceLabels: Partial<
  Record<NotificationType, { prefix: string; key: "newSermon" | "churchLife" | "weeklyBulletin" }>
> = {
  sermon_published: { prefix: "New sermon:", key: "newSermon" },
  life_post_published: { prefix: "Church life:", key: "churchLife" },
  weekly_bulletin_published: { prefix: "Weekly bulletin:", key: "weeklyBulletin" }
};

const labels: Record<
  ContentLocale,
  Record<"newSermon" | "churchLife" | "weeklyBulletin" | "prayerTitle" | "prayerBody" | "colon", string>
> = {
  en: {
    newSermon: "New sermon", churchLife: "Church life", weeklyBulletin: "Weekly bulletin",
    prayerTitle: "Prayer update", prayerBody: "A new prayer update is available.", colon: ": "
  },
  es: {
    newSermon: "Nuevo sermón", churchLife: "Vida de la iglesia", weeklyBulletin: "Boletín semanal",
    prayerTitle: "Novedad de oración", prayerBody: "Hay una nueva petición de oración.", colon: ": "
  },
  "zh-Hans": {
    newSermon: "新讲道", churchLife: "教会生活", weeklyBulletin: "每周周报",
    prayerTitle: "代祷更新", prayerBody: "有新的代祷事项。", colon: "："
  },
  "zh-Hant": {
    newSermon: "新講道", churchLife: "教會生活", weeklyBulletin: "每週週報",
    prayerTitle: "代禱更新", prayerBody: "有新的代禱事項。", colon: "："
  }
};
