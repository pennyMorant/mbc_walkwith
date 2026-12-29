import type {
  GroupApplication,
  GroupMaterialAssignment
} from "@mbc/api-contracts";

import {
  groupApplications,
  groupMaterialAssignments
} from "../../shared/db/schema/groups.js";

type GroupApplicationRow = typeof groupApplications.$inferSelect;

export function applicationFromRow(row: GroupApplicationRow): GroupApplication {
  return {
    id: row.id,
    groupId: row.groupId,
    userId: row.userId,
    memberDisplayName: row.memberDisplayName,
    memberEmail: row.memberEmail,
    status: row.status,
    note: row.note,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString()
  };
}

export function materialAssignmentFromRow(
  row: typeof groupMaterialAssignments.$inferSelect
): GroupMaterialAssignment {
  return {
    id: row.id,
    groupId: row.groupId,
    materialType: row.materialType,
    materialId: row.materialId,
    title: row.title,
    status: row.status,
    dueAt: row.dueAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString()
  };
}
