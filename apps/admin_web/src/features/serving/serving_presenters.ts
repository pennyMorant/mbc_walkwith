import type {
  ServingAssignment,
  ServingCheckInRecord,
  ServingMemberOption
} from "@mbc/api-contracts";

import { codeLabel, codeLabelItems, type Translate } from "@/core/i18n/code_labels";

export function servingMemberLabel(member: ServingMemberOption): string {
  return member.displayName
    ? `${member.displayName} · ${member.email}`
    : member.email;
}

export function servingMemberLabelById(
  members: ServingMemberOption[],
  userId: string
): string {
  const member = members.find((item) => item.id === userId);
  return member ? servingMemberLabel(member) : userId;
}

export function servingAssignmentLabel(assignment: ServingAssignment): string {
  return `${assignment.title} · ${assignment.memberDisplayName}`;
}

export function formatServingDateTime(
  value: string | null,
  locale: string
): string {
  if (!value) {
    return "—";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(date);
}

export function servingCheckInRequiresReason(
  current: ServingCheckInRecord | undefined,
  nextStatus: ServingCheckInRecord["status"]
): boolean {
  return Boolean(current && current.status !== nextStatus);
}

/** The serving codes the page names, each under `servingLabel.<kind>`. */
export type ServingLabelKind =
  | "assignmentStatus"
  | "availability"
  | "checkIn"
  | "setupStatus";

export function servingLabel(t: Translate, kind: ServingLabelKind, code: string) {
  return codeLabel(t, `servingLabel.${kind}`, code);
}

/** Select items for a kind; with `allTitle`, "" (every value) comes first. */
export function servingLabelItems(
  t: Translate,
  kind: ServingLabelKind,
  codes: readonly string[],
  allTitle?: string
) {
  return codeLabelItems(t, `servingLabel.${kind}`, codes, allTitle);
}
