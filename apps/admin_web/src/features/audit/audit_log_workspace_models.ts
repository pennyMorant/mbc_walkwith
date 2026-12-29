import type { AuditLogFilters } from "@/core/api/audit_logs";

/** The action filter's default: everything but lists and records only looked at. */
export const auditChangesFilter = "changes";

export type AuditLogFilterForm = {
  actorUserId: string;
  action: string;
  resourceType: string;
  resourceId: string;
};

export type AuditLogFilterSnapshot = Readonly<AuditLogFilterForm>;

export function createAuditLogFilterForm(): AuditLogFilterForm {
  return {
    actorUserId: "",
    action: auditChangesFilter,
    resourceType: "",
    resourceId: ""
  };
}

export function auditLogFilterSnapshot(
  form: AuditLogFilterForm
): AuditLogFilterSnapshot {
  return {
    actorUserId: form.actorUserId.trim(),
    action: form.action.trim(),
    resourceType: form.resourceType.trim(),
    resourceId: form.resourceId.trim()
  };
}

export function sameAuditLogFilters(
  first: AuditLogFilterSnapshot,
  second: AuditLogFilterSnapshot
) {
  return (
    first.actorUserId === second.actorUserId &&
    first.action === second.action &&
    first.resourceType === second.resourceType &&
    first.resourceId === second.resourceId
  );
}

/** The filters as the audit API takes them. */
export function auditLogListFilters({
  action,
  ...filters
}: AuditLogFilterSnapshot): AuditLogFilters {
  return action === auditChangesFilter
    ? { ...filters, scope: "changes" }
    : { ...filters, action };
}
