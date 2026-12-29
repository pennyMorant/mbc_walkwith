import type { AppLocale } from "./i18n";

/** The questions before an action that takes something away. Merged into the admin messages by `messages.ts`. */
export const confirmMessages: Record<AppLocale, Record<string, string>> = {
  en: {
    "confirm.keep": "Keep it",
    "confirm.sermonDelete.title": "Delete “{name}”?",
    "confirm.sermonDelete.message":
      "The sermon goes with its recording, notes and verses. This cannot be undone. To take it out of the App only, archive it.",
    "confirm.sermonArchive.title": "Archive “{name}”?",
    "confirm.sermonArchive.message":
      "The App no longer shows this sermon. “Draft” brings it back for editing.",
    "confirm.sermonAudioDelete.title": "Delete the recording?",
    "confirm.sermonAudioDelete.message":
      "The recording of “{name}” is deleted and can no longer be played. This cannot be undone; it would have to be uploaded again.",
    "confirm.knowledgeDelete.title": "Delete “{name}”?",
    "confirm.knowledgeDelete.message":
      "The Bible reader no longer explains this name. This cannot be undone.",
    "confirm.enrollmentCancel.title": "Cancel {name}'s enrollment?",
    "confirm.enrollmentCancel.message":
      "A cancelled enrollment cannot be opened again.",
    "confirm.enrollmentCancel.action": "Cancel enrollment",
    "confirm.enrollmentComplete.title": "Mark the course as completed by {name}?",
    "confirm.enrollmentComplete.message":
      "A completed enrollment cannot be changed again.",
    "confirm.assignmentCancel.title": "Cancel {name}'s assignment?",
    "confirm.assignmentCancel.message":
      "“{assignment}” is shown to them as cancelled. You can confirm it again later.",
    "confirm.assignmentCancel.action": "Cancel assignment"
  },
  es: {
    "confirm.keep": "Conservar",
    "confirm.sermonDelete.title": "¿Eliminar «{name}»?",
    "confirm.sermonDelete.message":
      "La predicación se elimina con su grabación, sus notas y sus versículos. No se puede deshacer. Para quitarla solo de la App, archívela.",
    "confirm.sermonArchive.title": "¿Archivar «{name}»?",
    "confirm.sermonArchive.message":
      "La App dejará de mostrar esta predicación. «Borrador» permite volver a editarla.",
    "confirm.sermonAudioDelete.title": "¿Eliminar la grabación?",
    "confirm.sermonAudioDelete.message":
      "La grabación de «{name}» se elimina y ya no se podrá escuchar. No se puede deshacer; habría que subirla de nuevo.",
    "confirm.knowledgeDelete.title": "¿Eliminar «{name}»?",
    "confirm.knowledgeDelete.message":
      "El lector de la Biblia dejará de explicar este nombre. No se puede deshacer.",
    "confirm.enrollmentCancel.title": "¿Cancelar la inscripción de {name}?",
    "confirm.enrollmentCancel.message":
      "Una inscripción cancelada no se puede volver a abrir.",
    "confirm.enrollmentCancel.action": "Cancelar inscripción",
    "confirm.enrollmentComplete.title": "¿Marcar el curso como completado por {name}?",
    "confirm.enrollmentComplete.message":
      "Una inscripción completada no se puede volver a cambiar.",
    "confirm.assignmentCancel.title": "¿Cancelar la asignación de {name}?",
    "confirm.assignmentCancel.message":
      "«{assignment}» le aparecerá como cancelada. Puede confirmarla de nuevo más tarde.",
    "confirm.assignmentCancel.action": "Cancelar asignación"
  },
  "zh-Hans": {
    "confirm.keep": "先不取消",
    "confirm.sermonDelete.title": "删除讲道《{name}》？",
    "confirm.sermonDelete.message":
      "录音、笔记和经文会一起删除，无法恢复。如果只是不想让它出现在 App 里，请用“归档”。",
    "confirm.sermonArchive.title": "归档讲道《{name}》？",
    "confirm.sermonArchive.message":
      "App 里不再显示这篇讲道。以后可以点“草稿”，把它拿回来继续编辑。",
    "confirm.sermonAudioDelete.title": "删除录音？",
    "confirm.sermonAudioDelete.message":
      "《{name}》的录音会被删除，不能再播放，也无法恢复，只能重新上传。",
    "confirm.knowledgeDelete.title": "删除“{name}”？",
    "confirm.knowledgeDelete.message": "读经时不再显示这个名字的介绍。此操作无法撤销。",
    "confirm.enrollmentCancel.title": "取消 {name} 的报名？",
    "confirm.enrollmentCancel.message": "报名取消后不能再改回来。",
    "confirm.enrollmentCancel.action": "取消报名",
    "confirm.enrollmentComplete.title": "把 {name} 标为已完成课程？",
    "confirm.enrollmentComplete.message": "标为已完成后不能再改动。",
    "confirm.assignmentCancel.title": "取消 {name} 的服事安排？",
    "confirm.assignmentCancel.message": "对方会看到“{assignment}”已取消。以后可以重新确认。",
    "confirm.assignmentCancel.action": "取消安排"
  },
  "zh-Hant": {
    "confirm.keep": "先不取消",
    "confirm.sermonDelete.title": "刪除講道《{name}》？",
    "confirm.sermonDelete.message":
      "錄音、筆記和經文會一起刪除，無法復原。如果只是不想讓它出現在 App 裡，請用「歸檔」。",
    "confirm.sermonArchive.title": "歸檔講道《{name}》？",
    "confirm.sermonArchive.message":
      "App 裡不再顯示這篇講道。以後可以點「草稿」，把它拿回來繼續編輯。",
    "confirm.sermonAudioDelete.title": "刪除錄音？",
    "confirm.sermonAudioDelete.message":
      "《{name}》的錄音會被刪除，不能再播放，也無法復原，只能重新上傳。",
    "confirm.knowledgeDelete.title": "刪除「{name}」？",
    "confirm.knowledgeDelete.message": "讀經時不再顯示這個名字的介紹。此操作無法復原。",
    "confirm.enrollmentCancel.title": "取消 {name} 的報名？",
    "confirm.enrollmentCancel.message": "報名取消後不能再改回來。",
    "confirm.enrollmentCancel.action": "取消報名",
    "confirm.enrollmentComplete.title": "把 {name} 標為已完成課程？",
    "confirm.enrollmentComplete.message": "標為已完成後不能再改動。",
    "confirm.assignmentCancel.title": "取消 {name} 的服事安排？",
    "confirm.assignmentCancel.message": "對方會看到「{assignment}」已取消。以後可以重新確認。",
    "confirm.assignmentCancel.action": "取消安排"
  }
};
