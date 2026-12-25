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
  if (!copy) return sourcePayload(input);
  return {
    ...sourcePayload(input),
    ...(copy.title ? { title: copy.title } : {}),
    ...(copy.body ? { body: copy.body } : {})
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

function notificationTitle(input: NotificationIntent, locale: ContentLocale, fields: Record<string, string>) {
  if (input.type === "sermon_published") {
    return `${localizedLabel(locale, "newSermon")}: ${fields.title ?? input.title.replace(/^New sermon:\s*/, "")}`;
  }
  if (input.type === "life_post_published") {
    return `${localizedLabel(locale, "churchLife")}: ${fields.title ?? input.title.replace(/^Church life:\s*/, "")}`;
  }
  if (input.type === "weekly_bulletin_published") {
    return `${localizedLabel(locale, "weeklyBulletin")}: ${fields.title ?? input.title.replace(/^Weekly bulletin:\s*/, "")}`;
  }
  return input.title;
}

function notificationBody(input: NotificationIntent, fields: Record<string, string>) {
  if (input.type === "sermon_published") return excerpt(fields.summary ?? fields.title ?? input.body, notificationBodyLength);
  if (input.type === "life_post_published") return excerpt(fields.body ?? fields.meta ?? input.body, notificationBodyLength);
  if (input.type === "weekly_bulletin_published") return excerpt(fields.meta ?? fields.body ?? input.body, notificationBodyLength);
  return input.body;
}

function localizedLabel(locale: ContentLocale, key: "newSermon" | "churchLife" | "weeklyBulletin") {
  const labels: Record<ContentLocale, Record<typeof key, string>> = {
    en: { newSermon: "New sermon", churchLife: "Church life", weeklyBulletin: "Weekly bulletin" },
    es: { newSermon: "Nuevo sermón", churchLife: "Vida de la iglesia", weeklyBulletin: "Boletín semanal" },
    "zh-Hans": { newSermon: "新讲道", churchLife: "教会生活", weeklyBulletin: "每周周报" },
    "zh-Hant": { newSermon: "新講道", churchLife: "教會生活", weeklyBulletin: "每週週報" }
  };
  return labels[locale][key];
}
