import type { AuditLog } from "@mbc/api-contracts";

import { auditVerbs } from "@/core/i18n/audit_messages";
import { codeLabelOrPhrase, readableCode, type Translate } from "@/core/i18n/code_labels";

import { auditChangesFilter } from "./audit_log_workspace_models";
import { auditRecordTypes } from "./audit_record_types";

/**
 * What an audit entry did, in words. The backend records actions as
 * `<record>.<verb>` ("sermon.update", "giving.statement.download"); the
 * record type has its own column, so the action reads as the verb
 * ("Updated"), or as a whole-code name where the middle part matters
 * ("Updated task progress"). A code not named reads as a phrase
 * ("Sermon foo bar") rather than as the raw code.
 */
export function auditActionLabel(t: Translate, action: string) {
  const wholeKey = `auditLabel.action.${action}`;
  const whole = t(wholeKey);
  if (whole !== wholeKey) return whole;
  const verb = action.split(".").at(-1) ?? action;
  const verbKey = `auditLabel.verb.${verb}`;
  const label = t(verbKey);
  return label === verbKey ? readableCode(action) : label;
}

export function auditRecordTypeLabel(t: Translate, resourceType: string) {
  return codeLabelOrPhrase(t, "resourceLabel", resourceType);
}

// Entries about a whole list or a run, not one record, carry a word in
// place of a record id.
const scopeWords = new Set(["list", "runtime", "login", "export", "due"]);

/** The record's id, or "" when the entry is not about one record. */
export function auditRecordId(log: Pick<AuditLog, "resourceId">) {
  return scopeWords.has(log.resourceId) ? "" : log.resourceId;
}

/** The first part of an id, enough to tell two accounts apart. */
export function shortId(id: string) {
  return id.replace(/-/g, "").slice(0, 8);
}

/**
 * Who did it. Audit entries carry only the account id, so the page passes
 * the names it can read (admin accounts with `users:read`); any other
 * account reads as "Account 1516f3de" and keeps its full id in the drawer.
 */
export function auditActorLabel(
  t: Translate,
  log: Pick<AuditLog, "actorUserId">,
  names: ReadonlyMap<string, string>
) {
  if (!log.actorUserId) return t("audit.systemActor");
  return (
    names.get(log.actorUserId) ??
    t("audit.actorAccount").replace("{id}", shortId(log.actorUserId))
  );
}

/**
 * Action filter choices. The audit API matches the action by a part of
 * its code, so each verb is sent as ".<verb>" and matches every record
 * type's action of that verb.
 */
export function auditActionItems(t: Translate) {
  const items = auditVerbs
    .map((verb) => ({ title: t(`auditLabel.verb.${verb}`), value: `.${verb}` }))
    .sort((first, second) => first.title.localeCompare(second.title));
  return [
    { title: t("audit.filter.changes"), value: auditChangesFilter },
    { title: t("audit.filter.allActions"), value: "" },
    ...items
  ];
}

/** Record type filter choices, by name; the API matches the type exactly. */
export function auditRecordTypeItems(t: Translate) {
  const items = auditRecordTypes
    .map((type) => ({ title: auditRecordTypeLabel(t, type), value: type }))
    .sort((first, second) => first.title.localeCompare(second.title));
  return [{ title: t("audit.filter.allRecordTypes"), value: "" }, ...items];
}
