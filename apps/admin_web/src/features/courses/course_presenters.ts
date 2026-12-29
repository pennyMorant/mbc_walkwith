import type {
  CourseEnrollmentStatus,
  CourseLessonStatus,
  CourseStatus
} from "@mbc/api-contracts";

import { codeLabel, codeLabelItems, type Translate } from "@/core/i18n/code_labels";
import type { AdminStatusTone } from "@/core/ui/AdminStatusBadge.vue";

export function formatCourseDateTime(
  value: string | null | undefined,
  locale: string
) {
  if (!value) {
    return "";
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(locale, {
        dateStyle: "medium",
        timeStyle: "short"
      }).format(date);
}

/** The course codes the page names, each under `courseLabel.<kind>`. */
export type CourseLabelKind =
  | "status"
  | "lessonStatus"
  | "enrollmentStatus";

export function courseLabel(t: Translate, kind: CourseLabelKind, code: string) {
  return codeLabel(t, `courseLabel.${kind}`, code);
}

/** Select items for a kind; with `allTitle`, "" (every value) comes first. */
export function courseLabelItems(
  t: Translate,
  kind: CourseLabelKind,
  codes: readonly string[],
  allTitle?: string
) {
  return codeLabelItems(t, `courseLabel.${kind}`, codes, allTitle);
}

/** A course open for sign-up reads as active; one under way is marked. */
export function courseStatusTone(status: CourseStatus): AdminStatusTone {
  if (status === "open") return "success";
  if (status === "in_progress") return "info";
  return "neutral";
}

export function courseLessonStatusTone(status: CourseLessonStatus): AdminStatusTone {
  if (status === "published") return "success";
  if (status === "scheduled") return "info";
  return "neutral";
}

/** A submitted enrollment waits for a decision. */
export function courseEnrollmentStatusTone(
  status: CourseEnrollmentStatus
): AdminStatusTone {
  if (status === "submitted") return "warning";
  if (status === "enrolled") return "success";
  if (status === "waitlisted") return "info";
  return "neutral";
}
