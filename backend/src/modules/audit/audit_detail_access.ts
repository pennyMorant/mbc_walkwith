import type { AdminPermission, AdminRole, AuditLog } from "@mbc/api-contracts";

import { roleHasPermission } from "../admin/auth/admin-rbac.js";

/**
 * The permission that shows records of each type about money or people. An
 * audit row's detail may hold amounts, a member's id or what a request is
 * about, so only an admin who may read the records themselves reads it. A
 * new record type of that kind is added here with its module.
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
  ["event_registration", "life_posts:read"],
  ["group_application", "groups:read"],
  ["group_membership", "groups:read"],
  ["group_attendance_record", "groups:read"],
  ["course_enrollment", "courses:read"],
  ["serving_assignment", "serving:read"],
  ["serving_availability", "serving:read"],
  ["serving_check_in", "serving:read"],
  ["discipleship_assignment", "discipleship:read"],
  ["discipleship_task_progress", "discipleship:read"],
  ["reading_plan_assignment", "reading_plans:read"],
  ["bible_verse_note", "bible_notes:read"],
  ["sermon_discussion_response", "sermon_guides:read"]
]);

/** The row as an admin of the role reads it: that it happened, always. */
export function auditLogForRole(log: AuditLog, role: AdminRole): AuditLog {
  const permission = detailPermissions.get(log.resourceType);
  return !permission || roleHasPermission(role, permission)
    ? log
    : { ...log, beforeJson: null, afterJson: null };
}
