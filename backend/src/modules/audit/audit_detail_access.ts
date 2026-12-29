import type { AdminPermission, AdminRole, AuditLog } from "@mbc/api-contracts";

import { roleHasPermission } from "../admin/auth/admin-rbac.js";

/**
 * The permission that shows the audit detail of each record type. The detail
 * of a record about money or people may hold amounts, a member's id or what
 * a request is about, so only an admin who may read the records themselves
 * reads it. "audit:read" shows the rest to every reader of the log. A type
 * that is not listed shows its detail to nobody, so a new one is added here
 * with its module.
 */
const detailPermissions = new Map<string, AdminPermission>([
  ["giving_fund", "giving:read"],
  ["giving_transaction", "giving:read"],
  ["giving_statement", "giving:read"],
  ["giving_reconciliation", "giving:read"],
  ["payment_provider_event", "giving:read"],
  ["care_request", "care:read"],
  ["care_follow_up", "care:read"],
  ["care_assignee", "care:read"],
  ["prayer_request", "prayer:read"],
  ["newcomer", "newcomers:read"],
  ["newcomer_follow_up", "newcomers:read"],
  ["member", "users:read"],
  ["member_external_identity", "users:read"],
  ["admin_user", "users:read"],
  ["directory_household", "directory:read"],
  ["event_registration", "life_posts:read"],
  ["group_application", "groups:read"],
  ["group_membership", "groups:read"],
  ["course_enrollment", "courses:read"],
  ["serving_assignment", "serving:read"],
  ["serving_availability", "serving:read"],
  ["serving_check_in", "serving:read"],
  ["reading_plan_assignment", "reading_plans:read"],
  ["bible_verse_note", "bible_notes:read"],
  ["admin_auth", "audit:read"],
  ["ai_budget", "audit:read"],
  ["ai_policy", "audit:read"],
  ["ai_provider", "audit:read"],
  ["ai_task", "audit:read"],
  ["bible_passage", "audit:read"],
  ["bible_knowledge", "audit:read"],
  ["course", "audit:read"],
  ["course_lesson", "audit:read"],
  ["event_recap", "audit:read"],
  ["group", "audit:read"],
  ["group_material_assignment", "audit:read"],
  ["life_post", "audit:read"],
  ["life_post_image", "audit:read"],
  ["life_post_notification", "audit:read"],
  ["media_asset", "audit:read"],
  ["media_cleanup_task", "audit:read"],
  ["notification", "audit:read"],
  ["notification_delivery_task", "audit:read"],
  ["other", "audit:read"],
  ["reading_plan", "audit:read"],
  ["sermon", "audit:read"],
  ["sermon_audio_cleanup_task", "audit:read"],
  ["sermon_discussion_guide", "audit:read"],
  ["serving_role", "audit:read"],
  ["serving_team", "audit:read"],
  ["setting", "audit:read"],
  ["worship_schedule", "audit:read"],
  ["worship_service", "audit:read"]
]);

export function hasAuditDetailRule(resourceType: string) {
  return detailPermissions.has(resourceType);
}

/** The row as an admin of the role reads it: that it happened, always. */
export function auditLogForRole(log: AuditLog, role: AdminRole): AuditLog {
  const permission = detailPermissions.get(log.resourceType);
  return permission && roleHasPermission(role, permission)
    ? log
    : { ...log, beforeJson: null, afterJson: null };
}
