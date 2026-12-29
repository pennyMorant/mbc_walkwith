import type {
  ReadingPlan,
  ReadingPlanDay,
  ReadingPlanDayProgress
} from "@mbc/api-contracts";
import { scriptureReferenceSchema } from "@mbc/api-contracts";

import {
  readingPlanDayProgress,
  readingPlanDays,
  readingPlans
} from "../../shared/db/schema/reading_plans.js";

export function planFromRow(row: typeof readingPlans.$inferSelect): ReadingPlan {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    status: row.status,
    visibility: row.visibility,
    locale: row.locale,
    durationDays: row.durationDays,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString()
  };
}

export function dayFromRow(row: typeof readingPlanDays.$inferSelect): ReadingPlanDay {
  return {
    id: row.id,
    planId: row.planId,
    dayNumber: row.dayNumber,
    title: row.title,
    description: row.description,
    references: zodReferences(row.references),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString()
  };
}

export function progressFromRow(
  row: typeof readingPlanDayProgress.$inferSelect
): ReadingPlanDayProgress {
  return {
    id: row.id,
    assignmentId: row.assignmentId,
    dayId: row.dayId,
    status: row.status,
    note: row.note,
    completedAt: row.completedAt?.toISOString() ?? null,
    updatedAt: row.updatedAt.toISOString()
  };
}

function zodReferences(value: unknown) {
  return scriptureReferenceSchema.array().parse(value ?? []);
}
