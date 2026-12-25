import type { AppLocale } from "./i18n";

/**
 * Names for the codes the media API returns: visibility, consent, where an
 * image is used, and cleanup statuses and reasons. Read through
 * `mediaLabel()`; merged into the admin messages by `i18n.ts`, and kept apart
 * so tests can check every locale.
 */
export const mediaMessages: Record<AppLocale, Record<string, string>> = {
  en: {
    "mediaLabel.cleanupStatus.pending": "Waiting",
    "mediaLabel.cleanupStatus.failed": "Failed",
    "mediaLabel.cleanupStatus.succeeded": "Done",
    "mediaLabel.visibility.public": "Public",
    "mediaLabel.visibility.private": "Private",
    "mediaLabel.consentStatus.pending": "Waiting for consent",
    "mediaLabel.consentStatus.approved": "Consent given",
    "mediaLabel.consentStatus.restricted": "Do not use",
    "mediaLabel.cleanupReason.unbound_upload": "Uploaded but never used",
    "mediaLabel.cleanupReason.relocated_source": "File moved elsewhere",
    "mediaLabel.usageSource.life_post": "Church life",
    "mediaLabel.usageSource.public_landing": "Church website",
    "mediaLabel.usageSlot.life_post_image": "Post image",
    "mediaLabel.usageSlot.landing_hero_image": "Main image",
    "mediaLabel.usageSlot.landing_service_image": "Service image",
    "mediaLabel.usageSlot.landing_person_image": "Person image",
    "mediaLabel.usageSlot.landing_gallery_image": "Gallery image"
  },
  es: {
    "mediaLabel.cleanupStatus.pending": "En espera",
    "mediaLabel.cleanupStatus.failed": "Con error",
    "mediaLabel.cleanupStatus.succeeded": "Hecho",
    "mediaLabel.visibility.public": "Pública",
    "mediaLabel.visibility.private": "Privada",
    "mediaLabel.consentStatus.pending": "Falta la autorización",
    "mediaLabel.consentStatus.approved": "Autorizada",
    "mediaLabel.consentStatus.restricted": "No usar",
    "mediaLabel.cleanupReason.unbound_upload": "Subida sin usar",
    "mediaLabel.cleanupReason.relocated_source": "Archivo trasladado",
    "mediaLabel.usageSource.life_post": "Vida de la iglesia",
    "mediaLabel.usageSource.public_landing": "Sitio web de la iglesia",
    "mediaLabel.usageSlot.life_post_image": "Imagen de la publicación",
    "mediaLabel.usageSlot.landing_hero_image": "Imagen principal",
    "mediaLabel.usageSlot.landing_service_image": "Imagen del culto",
    "mediaLabel.usageSlot.landing_person_image": "Imagen de una persona",
    "mediaLabel.usageSlot.landing_gallery_image": "Imagen de la galería"
  },
  "zh-Hans": {
    "mediaLabel.cleanupStatus.pending": "等待中",
    "mediaLabel.cleanupStatus.failed": "失败",
    "mediaLabel.cleanupStatus.succeeded": "已完成",
    "mediaLabel.visibility.public": "公开",
    "mediaLabel.visibility.private": "不公开",
    "mediaLabel.consentStatus.pending": "待授权",
    "mediaLabel.consentStatus.approved": "已授权",
    "mediaLabel.consentStatus.restricted": "不可使用",
    "mediaLabel.cleanupReason.unbound_upload": "上传后未使用",
    "mediaLabel.cleanupReason.relocated_source": "文件已移到别处",
    "mediaLabel.usageSource.life_post": "教会生活",
    "mediaLabel.usageSource.public_landing": "教会网站",
    "mediaLabel.usageSlot.life_post_image": "内容图片",
    "mediaLabel.usageSlot.landing_hero_image": "首屏图片",
    "mediaLabel.usageSlot.landing_service_image": "聚会图片",
    "mediaLabel.usageSlot.landing_person_image": "人物图片",
    "mediaLabel.usageSlot.landing_gallery_image": "照片墙图片"
  },
  "zh-Hant": {
    "mediaLabel.cleanupStatus.pending": "等待中",
    "mediaLabel.cleanupStatus.failed": "失敗",
    "mediaLabel.cleanupStatus.succeeded": "已完成",
    "mediaLabel.visibility.public": "公開",
    "mediaLabel.visibility.private": "不公開",
    "mediaLabel.consentStatus.pending": "待授權",
    "mediaLabel.consentStatus.approved": "已授權",
    "mediaLabel.consentStatus.restricted": "不可使用",
    "mediaLabel.cleanupReason.unbound_upload": "上傳後未使用",
    "mediaLabel.cleanupReason.relocated_source": "檔案已移到別處",
    "mediaLabel.usageSource.life_post": "教會生活",
    "mediaLabel.usageSource.public_landing": "教會網站",
    "mediaLabel.usageSlot.life_post_image": "內容圖片",
    "mediaLabel.usageSlot.landing_hero_image": "首屏圖片",
    "mediaLabel.usageSlot.landing_service_image": "聚會圖片",
    "mediaLabel.usageSlot.landing_person_image": "人物圖片",
    "mediaLabel.usageSlot.landing_gallery_image": "照片牆圖片"
  }
};
