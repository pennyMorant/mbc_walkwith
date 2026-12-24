import type { AppLocale } from "./i18n";

/**
 * Names for the codes the notification deliveries API returns: delivery
 * statuses, audiences and the member setting a delivery follows. The
 * notification types keep their names under `notifications.type.*` in
 * `i18n.ts`. Merged into the admin messages by `i18n.ts`.
 */
export const notificationMessages: Record<AppLocale, Record<string, string>> = {
  en: {
    "notificationLabel.status.queued": "Waiting to send",
    "notificationLabel.status.sent": "Sent",
    "notificationLabel.status.failed": "Failed",
    "notificationLabel.status.retrying": "Will retry",
    "notificationLabel.status.cancelled": "Cancelled",
    "notificationLabel.audience.public": "Everyone",
    "notificationLabel.audience.members": "Members",
    "notificationLabel.audience.member_specific": "Chosen members",
    "notificationLabel.preference.weeklyBulletin": "Weekly bulletin",
    "notificationLabel.preference.sermonPublished": "New sermons",
    "notificationLabel.preference.lifePostPublished": "Church life posts",
    "notificationLabel.preference.prayerUpdates": "Prayer updates",
    "notifications.column.notification": "Notification"
  },
  es: {
    "notificationLabel.status.queued": "En espera de envío",
    "notificationLabel.status.sent": "Enviada",
    "notificationLabel.status.failed": "Falló",
    "notificationLabel.status.retrying": "Se reintentará",
    "notificationLabel.status.cancelled": "Cancelada",
    "notificationLabel.audience.public": "Todos",
    "notificationLabel.audience.members": "Miembros",
    "notificationLabel.audience.member_specific": "Miembros elegidos",
    "notificationLabel.preference.weeklyBulletin": "Boletín semanal",
    "notificationLabel.preference.sermonPublished": "Sermones nuevos",
    "notificationLabel.preference.lifePostPublished": "Publicaciones de la iglesia",
    "notificationLabel.preference.prayerUpdates": "Novedades de oración",
    "notifications.column.notification": "Notificación"
  },
  "zh-Hans": {
    "notificationLabel.status.queued": "等待发送",
    "notificationLabel.status.sent": "已发送",
    "notificationLabel.status.failed": "发送失败",
    "notificationLabel.status.retrying": "等待重试",
    "notificationLabel.status.cancelled": "已取消",
    "notificationLabel.audience.public": "所有人",
    "notificationLabel.audience.members": "会友",
    "notificationLabel.audience.member_specific": "指定会友",
    "notificationLabel.preference.weeklyBulletin": "每周周报",
    "notificationLabel.preference.sermonPublished": "新讲道",
    "notificationLabel.preference.lifePostPublished": "教会生活内容",
    "notificationLabel.preference.prayerUpdates": "代祷更新",
    "notifications.column.notification": "通知"
  },
  "zh-Hant": {
    "notificationLabel.status.queued": "等待傳送",
    "notificationLabel.status.sent": "已傳送",
    "notificationLabel.status.failed": "傳送失敗",
    "notificationLabel.status.retrying": "等待重試",
    "notificationLabel.status.cancelled": "已取消",
    "notificationLabel.audience.public": "所有人",
    "notificationLabel.audience.members": "會友",
    "notificationLabel.audience.member_specific": "指定會友",
    "notificationLabel.preference.weeklyBulletin": "每週週報",
    "notificationLabel.preference.sermonPublished": "新講道",
    "notificationLabel.preference.lifePostPublished": "教會生活內容",
    "notificationLabel.preference.prayerUpdates": "代禱更新",
    "notifications.column.notification": "通知"
  }
};
