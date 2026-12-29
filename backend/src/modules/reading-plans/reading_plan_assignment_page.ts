import type { ReadingPlanAssignment } from "@mbc/api-contracts";

import type { ReadingPlanAssignmentPage } from "./reading-plan.repository.js";

/**
 * Where a plan sorts in the viewer's list: open plans (no end time) first,
 * then by when they ended, newest first; then by when they last changed,
 * newest first, and the larger id, so no two plans tie. Times are ISO
 * strings in whole milliseconds, the precision the cursor carries and the
 * one both stores write; ids compare in code-unit order, as Postgres orders
 * uuids.
 */
export type ReadingPlanAssignmentKey = {
  endedAt: string | null;
  updatedAt: string;
  id: string;
};

const separator = "~";
const open = "open";

export function readingPlanAssignmentKey(assignment: {
  endedAt: Date | string | null;
  updatedAt: Date | string;
  id: string;
}): ReadingPlanAssignmentKey {
  return {
    endedAt:
      assignment.endedAt === null
        ? null
        : new Date(assignment.endedAt).toISOString(),
    updatedAt: new Date(assignment.updatedAt).toISOString(),
    id: assignment.id
  };
}

/** The cursor that names the plan at [key]. */
export function encodeReadingPlanAssignmentCursor(key: ReadingPlanAssignmentKey) {
  return [key.endedAt ?? open, key.updatedAt, key.id].join(separator);
}

/** A cursor the request schema accepted. */
export function decodeReadingPlanAssignmentCursor(
  value: string
): ReadingPlanAssignmentKey {
  const [endedAt, updatedAt, ...id] = value.split(separator);
  return {
    endedAt: endedAt === open ? null : new Date(endedAt!).toISOString(),
    updatedAt: new Date(updatedAt!).toISOString(),
    id: id.join(separator)
  };
}

/** Negative when [a] comes before [b] in the list. */
export function compareReadingPlanAssignmentKeys(
  a: ReadingPlanAssignmentKey,
  b: ReadingPlanAssignmentKey
) {
  if (a.endedAt !== b.endedAt) {
    if (a.endedAt === null) return -1;
    if (b.endedAt === null) return 1;
    return descending(a.endedAt, b.endedAt);
  }
  return a.updatedAt === b.updatedAt
    ? descending(a.id, b.id)
    : descending(a.updatedAt, b.updatedAt);
}

/**
 * The page of [assignments] after [cursor], in list order, at most [limit],
 * with the cursor of the next page when more follow.
 */
export function pageReadingPlanAssignments(
  assignments: ReadingPlanAssignment[],
  query: { limit: number; cursor?: string | undefined }
): ReadingPlanAssignmentPage {
  const cursor = query.cursor
    ? decodeReadingPlanAssignmentCursor(query.cursor)
    : null;
  const ordered = assignments
    .map((assignment) => ({
      assignment,
      key: readingPlanAssignmentKey(assignment)
    }))
    .sort((a, b) => compareReadingPlanAssignmentKeys(a.key, b.key))
    .filter(
      ({ key }) =>
        cursor === null || compareReadingPlanAssignmentKeys(key, cursor) > 0
    );
  const page = ordered.slice(0, query.limit);
  const last = page.at(-1);
  return {
    items: page.map(({ assignment }) => assignment),
    nextCursor:
      ordered.length > query.limit && last
        ? encodeReadingPlanAssignmentCursor(last.key)
        : null
  };
}

function descending(a: string, b: string) {
  return a < b ? 1 : a > b ? -1 : 0;
}
