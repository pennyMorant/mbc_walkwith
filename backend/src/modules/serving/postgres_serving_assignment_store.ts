import type {
  MemberServingAssignmentListQuery,
  ServingAssignment,
  ServingAssignmentListQuery,
  ServingAssignmentUpdateRequest
} from "@mbc/api-contracts";
import { and, asc, eq, ne, or, type SQL } from "drizzle-orm";
import { randomUUID } from "node:crypto";

import { containsText } from "../../shared/db/contains_text.js";
import type {
  AppDb,
  AppDbOrTransaction,
  AppTransaction
} from "../../shared/db/client.js";
import { createForClientRequest } from "../../shared/db/client_request_create.js";
import { afterListCursor } from "../../shared/db/list_cursor_filter.js";
import {
  servingAssignments,
  servingCheckIns,
  servingRoles,
  servingTeams
} from "../../shared/db/schema/serving.js";
import type { ClientRequestResult } from "../../shared/idempotency/client_request.js";
import {
  decodeListCursor,
  listPageFromRows,
  type ListPage
} from "../../shared/pagination/list_cursor.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import { PostgresAuditRepository } from "../audit/postgres-audit.repository.js";
import { assignmentFromJoinedRow } from "./postgres_serving_mappers.js";
import { lockServingWriters } from "./postgres_serving_write_locks.js";
import type { ServingAssignmentCreateRecord } from "./serving_client_request.js";
import type { ServingAssignmentWriteDecision } from "./serving.repository.js";
import {
  assignmentAnswerAfter,
  assignmentConflictIds,
  assignmentScheduleState
} from "./serving_schedule_rules.js";

export class PostgresServingAssignmentStore {
  constructor(private readonly db: AppDb) {}

  async list(
    query: ServingAssignmentListQuery
  ): Promise<ListPage<ServingAssignment>> {
    return this.selectAssignments(query);
  }

  async listForUser(
    userId: string,
    query: MemberServingAssignmentListQuery
  ): Promise<ListPage<ServingAssignment>> {
    return this.selectAssignments(
      { ...query, userId },
      ne(servingAssignments.status, "cancelled")
    );
  }

  async getById(assignmentId: string): Promise<ServingAssignment | null> {
    return selectAssignment(this.db, assignmentId);
  }

  async create(
    input: ServingAssignmentCreateRecord,
    decide: ServingAssignmentWriteDecision,
    audit: AuditLogBuilder<ServingAssignment>
  ): Promise<ClientRequestResult<ServingAssignment>> {
    const { clientRequest, ...details } = input;
    return this.db.transaction((transaction) =>
      createForClientRequest(transaction, {
        table: servingAssignments,
        request: clientRequest,
        toRecord: (row) => reloadAssignment(transaction, row.id),
        create: async (requestValues) => {
          await lockServingWriters(transaction, "role", [details.roleId]);
          await lockServingWriters(transaction, "assignment", [details.userId]);
          const existingRows = await transaction
            .select()
            .from(servingAssignments)
            .where(eq(servingAssignments.userId, details.userId))
            .for("update");
          const next = assignmentScheduleState({ id: randomUUID(), ...details });
          decide({
            current: null,
            next,
            nextTeamId: details.teamId,
            nextRoleId: details.roleId,
            nextRoleTeamId: await selectRoleTeamId(transaction, details.roleId),
            conflictingAssignmentIds: assignmentConflictIds(existingRows, next)
          });
          await transaction.insert(servingAssignments).values({
            ...details,
            ...requestValues,
            id: next.id,
            startsAt: new Date(details.startsAt),
            endsAt: details.endsAt ? new Date(details.endsAt) : null,
            updatedAt: new Date()
          });
          return auditedAssignment(transaction, next.id, audit);
        }
      })
    );
  }

  async update(
    assignmentId: string,
    input: ServingAssignmentUpdateRequest,
    decide: ServingAssignmentWriteDecision,
    audit: AuditLogBuilder<ServingAssignment>
  ): Promise<ServingAssignment | null> {
    return this.db.transaction(async (transaction) => {
      await lockServingWriters(transaction, "assignment_record", [
        assignmentId
      ]);
      const [snapshot] = await transaction
        .select()
        .from(servingAssignments)
        .where(eq(servingAssignments.id, assignmentId))
        .limit(1);
      if (!snapshot) {
        return null;
      }
      await lockServingWriters(transaction, "role", [
        snapshot.roleId,
        input.roleId ?? snapshot.roleId
      ]);
      await lockServingWriters(transaction, "assignment", [
        snapshot.userId,
        input.userId ?? snapshot.userId
      ]);
      const [existing] = await transaction
        .select()
        .from(servingAssignments)
        .where(eq(servingAssignments.id, assignmentId))
        .for("update")
        .limit(1);
      if (!existing) {
        return null;
      }
      const answer = assignmentAnswerAfter(existing, input);
      const next = assignmentScheduleState({
        id: assignmentId,
        userId: input.userId ?? existing.userId,
        startsAt: input.startsAt ?? existing.startsAt,
        endsAt:
          input.endsAt === undefined ? existing.endsAt : input.endsAt,
        status: answer.status
      });
      const existingRows = await transaction
        .select()
        .from(servingAssignments)
        .where(eq(servingAssignments.userId, next.userId))
        .for("update");
      const nextTeamId = input.teamId ?? existing.teamId;
      const nextRoleId = input.roleId ?? existing.roleId;
      const nextRoleTeamId = await selectRoleTeamId(transaction, nextRoleId);
      decide({
        current: assignmentScheduleState(existing),
        next,
        nextTeamId,
        nextRoleId,
        nextRoleTeamId,
        conflictingAssignmentIds: assignmentConflictIds(
          existingRows,
          next,
          assignmentId
        )
      });
      const [row] = await transaction
        .update(servingAssignments)
        .set({
          teamId: nextTeamId,
          roleId: nextRoleId,
          userId: next.userId,
          memberDisplayName:
            input.memberDisplayName?.trim() ?? existing.memberDisplayName,
          memberEmail: input.memberEmail?.trim() ?? existing.memberEmail,
          title: input.title?.trim() ?? existing.title,
          startsAt: new Date(next.startsAt),
          endsAt: next.endsAt ? new Date(next.endsAt) : null,
          location: input.location?.trim() ?? existing.location,
          status: next.status,
          note: input.note?.trim() ?? existing.note,
          responseNote: answer.responseNote,
          updatedAt: new Date()
        })
        .where(eq(servingAssignments.id, assignmentId))
        .returning({ id: servingAssignments.id });
      if (answer.reassigned) {
        await transaction
          .delete(servingCheckIns)
          .where(eq(servingCheckIns.assignmentId, assignmentId));
      }
      return row ? auditedAssignment(transaction, row.id, audit) : null;
    });
  }

  private async selectAssignments(
    query: ServingAssignmentListQuery,
    extraFilter?: SQL
  ): Promise<ListPage<ServingAssignment>> {
    const filters = [
      extraFilter,
      query.status ? eq(servingAssignments.status, query.status) : undefined,
      query.userId ? eq(servingAssignments.userId, query.userId) : undefined,
      query.query
        ? or(
            containsText(servingAssignments.title, query.query),
            containsText(servingAssignments.memberDisplayName, query.query),
            containsText(servingAssignments.memberEmail, query.query),
            containsText(servingTeams.name, query.query),
            containsText(servingRoles.name, query.query)
          )
        : undefined,
      afterListCursor(
        servingAssignments.startsAt,
        servingAssignments.id,
        query.cursor ? decodeListCursor(query.cursor) : null,
        "oldest_first"
      )
    ].filter((filter) => filter !== undefined);
    const rows = await this.db
      .select({
        assignment: servingAssignments,
        team: servingTeams,
        role: servingRoles
      })
      .from(servingAssignments)
      .innerJoin(servingTeams, eq(servingAssignments.teamId, servingTeams.id))
      .innerJoin(servingRoles, eq(servingAssignments.roleId, servingRoles.id))
      .where(filters.length > 0 ? and(...filters) : undefined)
      .orderBy(asc(servingAssignments.startsAt), asc(servingAssignments.id))
      .limit(query.limit + 1);
    return listPageFromRows(
      rows,
      query.limit,
      ({ assignment }) => ({ at: assignment.startsAt, id: assignment.id }),
      assignmentFromJoinedRow
    );
  }
}

async function selectAssignment(
  db: AppDbOrTransaction,
  assignmentId: string
): Promise<ServingAssignment | null> {
  const [row] = await db
    .select({
      assignment: servingAssignments,
      team: servingTeams,
      role: servingRoles
    })
    .from(servingAssignments)
    .innerJoin(servingTeams, eq(servingAssignments.teamId, servingTeams.id))
    .innerJoin(servingRoles, eq(servingAssignments.roleId, servingRoles.id))
    .where(eq(servingAssignments.id, assignmentId))
    .limit(1);
  return row ? assignmentFromJoinedRow(row) : null;
}

async function reloadAssignment(
  transaction: AppTransaction,
  assignmentId: string
): Promise<ServingAssignment> {
  const assignment = await selectAssignment(transaction, assignmentId);
  if (!assignment) {
    throw new Error("Failed to reload serving assignment.");
  }
  return assignment;
}

/** The assignment as the transaction wrote it, with its audit row recorded. */
async function auditedAssignment(
  transaction: AppTransaction,
  assignmentId: string,
  audit: AuditLogBuilder<ServingAssignment>
): Promise<ServingAssignment> {
  const assignment = await reloadAssignment(transaction, assignmentId);
  await new PostgresAuditRepository(transaction).record(audit(assignment));
  return assignment;
}

async function selectRoleTeamId(
  transaction: AppTransaction,
  roleId: string
) {
  const [role] = await transaction
    .select({ teamId: servingRoles.teamId })
    .from(servingRoles)
    .where(eq(servingRoles.id, roleId))
    .for("update")
    .limit(1);
  return role?.teamId ?? null;
}
