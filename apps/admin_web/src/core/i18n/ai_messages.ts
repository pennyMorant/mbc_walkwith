import type { AppLocale } from "./i18n";

/**
 * Names for the codes on an AI usage record: the outcome and the task. Read
 * through `aiLabel()`; merged into the admin messages by `i18n.ts`.
 */
export const aiMessages: Record<AppLocale, Record<string, string>> = {
  en: {
    "aiLabel.usageStatus.succeeded": "Done",
    "aiLabel.usageStatus.failed": "Failed",
    "aiLabel.task.sermon_summary": "Sermon summary",
    "aiLabel.task.sermon_outline": "Sermon outline",
    "aiLabel.task.life_post_draft": "Church life draft",
    "aiLabel.task.notification_draft": "Notification draft",
    "aiLabel.task.bible_study_help": "Bible study help",
    "aiLabel.task.sermon_qa": "Sermon questions",
    "aiLabel.task.content_translation": "Content translation"
  },
  es: {
    "aiLabel.usageStatus.succeeded": "Hecho",
    "aiLabel.usageStatus.failed": "Con error",
    "aiLabel.task.sermon_summary": "Resumen del sermón",
    "aiLabel.task.sermon_outline": "Bosquejo del sermón",
    "aiLabel.task.life_post_draft": "Borrador de vida de la iglesia",
    "aiLabel.task.notification_draft": "Borrador de notificación",
    "aiLabel.task.bible_study_help": "Ayuda para estudiar la Biblia",
    "aiLabel.task.sermon_qa": "Preguntas sobre el sermón",
    "aiLabel.task.content_translation": "Traducción de contenido"
  },
  "zh-Hans": {
    "aiLabel.usageStatus.succeeded": "已完成",
    "aiLabel.usageStatus.failed": "失败",
    "aiLabel.task.sermon_summary": "讲道摘要",
    "aiLabel.task.sermon_outline": "讲道大纲",
    "aiLabel.task.life_post_draft": "教会生活草稿",
    "aiLabel.task.notification_draft": "通知草稿",
    "aiLabel.task.bible_study_help": "查经帮助",
    "aiLabel.task.sermon_qa": "讲道问答",
    "aiLabel.task.content_translation": "内容翻译"
  },
  "zh-Hant": {
    "aiLabel.usageStatus.succeeded": "已完成",
    "aiLabel.usageStatus.failed": "失敗",
    "aiLabel.task.sermon_summary": "講道摘要",
    "aiLabel.task.sermon_outline": "講道大綱",
    "aiLabel.task.life_post_draft": "教會生活草稿",
    "aiLabel.task.notification_draft": "通知草稿",
    "aiLabel.task.bible_study_help": "查經幫助",
    "aiLabel.task.sermon_qa": "講道問答",
    "aiLabel.task.content_translation": "內容翻譯"
  }
};
