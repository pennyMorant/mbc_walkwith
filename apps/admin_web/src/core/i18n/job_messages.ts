import type { AppLocale } from "./i18n";

/**
 * Names for the codes the background jobs API returns: job kinds,
 * statuses, failure states and pipeline check results. Merged into the
 * admin messages by `i18n.ts`; the Jobs page reads them through
 * `codeLabel(t, "jobLabel.<kind>", code)`.
 */
export const jobMessages: Record<AppLocale, Record<string, string>> = {
  en: {
    "jobs.sermonFilter": "Sermon",
    "jobs.checkedAt": "Checked {time}",
    "jobs.allSermons": "All sermons",
    "jobLabel.type.transcript_import": "Transcript import",
    "jobLabel.type.outline_generation": "Outline drafting",
    "jobLabel.type.scripture_extraction": "Scripture references",
    "jobLabel.status.queued": "Waiting",
    "jobLabel.status.running": "Running",
    "jobLabel.status.succeeded": "Done",
    "jobLabel.status.failed": "Failed",
    "jobLabel.status.canceled": "Cancelled",
    "jobLabel.lifecycle.failed_recoverable": "Can be retried",
    "jobLabel.lifecycle.failed_terminal": "Needs a person",
    "jobLabel.check.ready": "Ready",
    "jobLabel.check.warning": "Check",
    "jobLabel.check.blocked": "Blocked"
  },
  es: {
    "jobs.sermonFilter": "Sermón",
    "jobs.checkedAt": "Comprobado: {time}",
    "jobs.allSermons": "Todos los sermones",
    "jobLabel.type.transcript_import": "Importación de transcripción",
    "jobLabel.type.outline_generation": "Borrador del bosquejo",
    "jobLabel.type.scripture_extraction": "Referencias bíblicas",
    "jobLabel.status.queued": "En espera",
    "jobLabel.status.running": "En curso",
    "jobLabel.status.succeeded": "Hecho",
    "jobLabel.status.failed": "Falló",
    "jobLabel.status.canceled": "Cancelado",
    "jobLabel.lifecycle.failed_recoverable": "Se puede reintentar",
    "jobLabel.lifecycle.failed_terminal": "Requiere una persona",
    "jobLabel.check.ready": "Listo",
    "jobLabel.check.warning": "Revisar",
    "jobLabel.check.blocked": "Bloqueado"
  },
  "zh-Hans": {
    "jobs.sermonFilter": "讲道",
    "jobs.checkedAt": "检查时间：{time}",
    "jobs.allSermons": "全部讲道",
    "jobLabel.type.transcript_import": "导入文稿",
    "jobLabel.type.outline_generation": "生成大纲草稿",
    "jobLabel.type.scripture_extraction": "提取经文引用",
    "jobLabel.status.queued": "排队中",
    "jobLabel.status.running": "运行中",
    "jobLabel.status.succeeded": "已完成",
    "jobLabel.status.failed": "失败",
    "jobLabel.status.canceled": "已取消",
    "jobLabel.lifecycle.failed_recoverable": "可以重试",
    "jobLabel.lifecycle.failed_terminal": "需要人工处理",
    "jobLabel.check.ready": "就绪",
    "jobLabel.check.warning": "需检查",
    "jobLabel.check.blocked": "受阻"
  },
  "zh-Hant": {
    "jobs.sermonFilter": "講道",
    "jobs.checkedAt": "檢查時間：{time}",
    "jobs.allSermons": "全部講道",
    "jobLabel.type.transcript_import": "匯入文稿",
    "jobLabel.type.outline_generation": "產生大綱草稿",
    "jobLabel.type.scripture_extraction": "擷取經文引用",
    "jobLabel.status.queued": "排隊中",
    "jobLabel.status.running": "執行中",
    "jobLabel.status.succeeded": "已完成",
    "jobLabel.status.failed": "失敗",
    "jobLabel.status.canceled": "已取消",
    "jobLabel.lifecycle.failed_recoverable": "可以重試",
    "jobLabel.lifecycle.failed_terminal": "需要人工處理",
    "jobLabel.check.ready": "就緒",
    "jobLabel.check.warning": "需檢查",
    "jobLabel.check.blocked": "受阻"
  }
};
