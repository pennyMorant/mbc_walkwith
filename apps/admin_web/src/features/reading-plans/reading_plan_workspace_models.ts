import type {
  ReadingPlanAssignmentStatus,
  ReadingPlanStatus,
  ReadingPlanVisibility
} from "@mbc/api-contracts";

export type ReadingPlanFilterForm = {
  query: string;
  status: ReadingPlanStatus | "";
  visibility: ReadingPlanVisibility | "";
  locale: string;
};

export type ReadingPlanAssignmentFilterForm = {
  status: ReadingPlanAssignmentStatus | "";
};

export function createReadingPlanFilterForm(): ReadingPlanFilterForm {
  return { query: "", status: "", visibility: "", locale: "" };
}

export function readingPlanFilterSnapshot(
  filters: ReadingPlanFilterForm
): ReadingPlanFilterForm {
  return {
    query: filters.query.trim(),
    status: filters.status,
    visibility: filters.visibility,
    locale: filters.locale.trim()
  };
}

export function sameReadingPlanFilters(
  current: ReadingPlanFilterForm,
  next: ReadingPlanFilterForm
) {
  return (
    current.query === next.query &&
    current.status === next.status &&
    current.visibility === next.visibility &&
    current.locale === next.locale
  );
}

export function createReadingPlanAssignmentFilterForm(): ReadingPlanAssignmentFilterForm {
  return { status: "" };
}

export function readingPlanAssignmentFilterSnapshot(
  filters: ReadingPlanAssignmentFilterForm
): ReadingPlanAssignmentFilterForm {
  return { status: filters.status };
}

export function sameReadingPlanAssignmentFilters(
  current: ReadingPlanAssignmentFilterForm,
  next: ReadingPlanAssignmentFilterForm
) {
  return current.status === next.status;
}
