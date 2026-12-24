import type {
  ReadingPlanDay,
  ReadingPlanStatus,
  ReadingPlanVisibility
} from "@mbc/api-contracts";

export function allowedReadingPlanStatuses(
  status?: ReadingPlanStatus
): ReadingPlanStatus[] {
  switch (status) {
    case "draft":
      return ["draft", "published", "archived"];
    case "published":
      return ["published", "paused", "archived"];
    case "paused":
      return ["paused", "draft", "published", "archived"];
    case "archived":
      return ["archived", "draft"];
    default:
      return ["draft"];
  }
}

export function readingPlanContentIsLocked(status?: ReadingPlanStatus) {
  return status === "published" || status === "archived";
}

export function readingPlanDayIsEditable(status?: ReadingPlanStatus) {
  return status === "draft" || status === "paused";
}

export function readingPlanVisibilityAllowsUserType(
  visibility: ReadingPlanVisibility | undefined,
  userType: "member" | "external"
) {
  return visibility !== "members" || userType === "member";
}

/**
 * What a count field (a duration, a chapter, a verse) says when Save is
 * pressed: nothing at 1 or more, else that it is empty or too small. The
 * field's `v-model.number` leaves an empty field as "".
 */
export function readingPlanCountMessage(
  t: (key: string) => string,
  value: number
): string | null {
  if (value > 0) return null;
  return String(value).trim() === ""
    ? t("form.required")
    : t("readingPlans.atLeastOne");
}

export function nextReadingPlanDayNumber(
  days: Pick<ReadingPlanDay, "dayNumber">[],
  durationDays: number
) {
  const existing = new Set(days.map((day) => day.dayNumber));
  for (let dayNumber = 1; dayNumber <= durationDays; dayNumber += 1) {
    if (!existing.has(dayNumber)) {
      return dayNumber;
    }
  }
  return Math.max(1, durationDays + 1);
}
