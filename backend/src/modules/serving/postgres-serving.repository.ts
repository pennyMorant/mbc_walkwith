import type {
  MemberServingAssignmentListQuery,
  ServingAssignment,
  ServingAssignmentListQuery,
  ServingAssignmentUpdateRequest,
  ServingAvailabilityListQuery,
  ServingAvailabilityRecord,
  ServingCheckInListQuery,
  ServingCheckInRecord,
  ServingCheckInUpsertRequest,
  ServingListQuery,
  ServingRole,
  ServingRoleUpdateRequest,
  ServingTeam,
  ServingTeamUpdateRequest
} from "@mbc/api-contracts";
import { and, desc, eq, or } from "drizzle-orm";

import { containsText } from "../../shared/db/contains_text.js";
import type { AppDb } from "../../shared/db/client.js";
import { createForClientRequest } from "../../shared/db/client_request_create.js";
import {
  servingAssignments,
  servingRoles,
  servingTeams
} from "../../shared/db/schema/serving.js";
import type { ClientRequestResult } from "../../shared/idempotency/client_request.js";
import type { ListPage } from "../../shared/pagination/list_cursor.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import { PostgresAuditRepository } from "../audit/postgres-audit.repository.js";
import type {
  ServingAssignmentCreateRecord,
  ServingAvailabilityCreateRecord,
  ServingRoleCreateRecord,
  ServingTeamCreateRecord
} from "./serving_client_request.js";
import type {
  ServingAssignmentWriteDecision,
  ServingAvailabilityWriteDecision,
  ServingCheckInWriteDecision,
  ServingRepository,
  ServingRoleWriteDecision
} from "./serving.repository.js";
import { PostgresServingAssignmentStore } from "./postgres_serving_assignment_store.js";
import { roleFromRow, teamFromRow } from "./postgres_serving_mappers.js";
import { PostgresServingSubresourceRepository } from "./postgres_serving_subresource_repository.js";
import { lockServingWriters } from "./postgres_serving_write_locks.js";

export class PostgresServingRepository implements ServingRepository {
  private readonly assignments: PostgresServingAssignmentStore;
  private readonly subresources: PostgresServingSubresourceRepository;

  constructor(private readonly db: AppDb) {
    this.assignments = new PostgresServingAssignmentStore(db);
    this.subresources = new PostgresServingSubresourceRepository(db);
  }

  async listTeams(query: ServingListQuery): Promise<ServingTeam[]> {
    const rows = await this.db
      .select()
      .from(servingTeams)
      .where(this.teamWhere(query))
      .orderBy(desc(servingTeams.updatedAt))
      .limit(query.limit);
    return rows.map(teamFromRow);
  }

  async getTeamById(teamId: string): Promise<ServingTeam | null> {
    const [row] = await this.db
      .select()
      .from(servingTeams)
      .where(eq(servingTeams.id, teamId))
      .limit(1);
    return row ? teamFromRow(row) : null;
  }

  async createTeam(
    input: ServingTeamCreateRecord,
    audit: AuditLogBuilder<ServingTeam>
  ): Promise<ClientRequestResult<ServingTeam>> {
    const { clientRequest, ...details } = input;
    return this.db.transaction((transaction) =>
      createForClientRequest(transaction, {
        table: servingTeams,
        request: clientRequest,
        toRecord: teamFromRow,
        create: async (requestValues) => {
          const [row] = await transaction
            .insert(servingTeams)
            .values({ ...details, ...requestValues, updatedAt: new Date() })
            .returning();
          if (!row) {
            throw new Error("Failed to create serving team.");
          }
          const team = teamFromRow(row);
          await new PostgresAuditRepository(transaction).record(audit(team));
          return team;
        }
      })
    );
  }

  async updateTeam(
    teamId: string,
    input: ServingTeamUpdateRequest,
    audit: AuditLogBuilder<ServingTeam>
  ): Promise<ServingTeam | null> {
    return this.db.transaction(async (transaction) => {
      const [existing] = await transaction
        .select()
        .from(servingTeams)
        .where(eq(servingTeams.id, teamId))
        .for("update")
        .limit(1);
      if (!existing) {
        return null;
      }
      const [row] = await transaction
        .update(servingTeams)
        .set({
          name: input.name?.trim() ?? existing.name,
          description:
            input.description === undefined
              ? existing.description
              : input.description.trim(),
          status: input.status ?? existing.status,
          updatedAt: new Date()
        })
        .where(eq(servingTeams.id, teamId))
        .returning();
      if (!row) {
        return null;
      }
      const team = teamFromRow(row);
      await new PostgresAuditRepository(transaction).record(audit(team));
      return team;
    });
  }

  async listRoles(
    query: ServingListQuery & { teamId?: string | undefined }
  ): Promise<ServingRole[]> {
    const filters = [
      query.teamId ? eq(servingRoles.teamId, query.teamId) : undefined,
      query.status ? eq(servingRoles.status, query.status) : undefined,
      query.query
        ? or(
            containsText(servingRoles.name, query.query),
            containsText(servingRoles.description, query.query)
          )
        : undefined
    ].filter((filter) => filter !== undefined);
    const rows = await this.db
      .select()
      .from(servingRoles)
      .where(filters.length > 0 ? and(...filters) : undefined)
      .orderBy(desc(servingRoles.updatedAt))
      .limit(query.limit);
    return rows.map(roleFromRow);
  }

  async getRoleById(roleId: string): Promise<ServingRole | null> {
    const [row] = await this.db
      .select()
      .from(servingRoles)
      .where(eq(servingRoles.id, roleId))
      .limit(1);
    return row ? roleFromRow(row) : null;
  }

  async createRole(
    input: ServingRoleCreateRecord,
    audit: AuditLogBuilder<ServingRole>
  ): Promise<ClientRequestResult<ServingRole> | null> {
    const { clientRequest, ...details } = input;
    return this.db.transaction((transaction) =>
      createForClientRequest(transaction, {
        table: servingRoles,
        request: clientRequest,
        toRecord: roleFromRow,
        create: async (requestValues) => {
          const [team] = await transaction
            .select({ id: servingTeams.id })
            .from(servingTeams)
            .where(eq(servingTeams.id, details.teamId))
            .for("key share")
            .limit(1);
          if (!team) {
            return null;
          }
          const [row] = await transaction
            .insert(servingRoles)
            .values({ ...details, ...requestValues, updatedAt: new Date() })
            .returning();
          if (!row) {
            throw new Error("Failed to create serving role.");
          }
          const role = roleFromRow(row);
          await new PostgresAuditRepository(transaction).record(audit(role));
          return role;
        }
      })
    );
  }

  async updateRole(
    roleId: string,
    input: ServingRoleUpdateRequest,
    decide: ServingRoleWriteDecision,
    audit: AuditLogBuilder<ServingRole>
  ): Promise<ServingRole | null> {
    return this.db.transaction(async (transaction) => {
      await lockServingWriters(transaction, "role", [roleId]);
      const [existing] = await transaction
        .select()
        .from(servingRoles)
        .where(eq(servingRoles.id, roleId))
        .for("update")
        .limit(1);
      if (!existing) {
        return null;
      }
      const nextTeamId = input.teamId ?? existing.teamId;
      const [nextTeam] = await transaction
        .select({ id: servingTeams.id })
        .from(servingTeams)
        .where(eq(servingTeams.id, nextTeamId))
        .for("update")
        .limit(1);
      const assignmentRows = await transaction
        .select({ id: servingAssignments.id })
        .from(servingAssignments)
        .where(eq(servingAssignments.roleId, roleId));
      decide({
        roleId,
        currentTeamId: existing.teamId,
        nextTeamId,
        nextTeamExists: nextTeam !== undefined,
        assignmentIds: assignmentRows.map((assignment) => assignment.id)
      });
      const [updated] = await transaction
        .update(servingRoles)
        .set({
          teamId: nextTeamId,
          name: input.name?.trim() ?? existing.name,
          description:
            input.description === undefined
              ? existing.description
              : input.description.trim(),
          status: input.status ?? existing.status,
          updatedAt: new Date()
        })
        .where(eq(servingRoles.id, roleId))
        .returning();
      if (!updated) {
        return null;
      }
      const role = roleFromRow(updated);
      await new PostgresAuditRepository(transaction).record(audit(role));
      return role;
    });
  }

  async listAssignments(
    query: ServingAssignmentListQuery
  ): Promise<ListPage<ServingAssignment>> {
    return this.assignments.list(query);
  }

  async listAssignmentsForUser(
    userId: string,
    query: MemberServingAssignmentListQuery
  ): Promise<ListPage<ServingAssignment>> {
    return this.assignments.listForUser(userId, query);
  }

  async getAssignmentById(
    assignmentId: string
  ): Promise<ServingAssignment | null> {
    return this.assignments.getById(assignmentId);
  }

  async createAssignment(
    input: ServingAssignmentCreateRecord,
    decide: ServingAssignmentWriteDecision,
    audit: AuditLogBuilder<ServingAssignment>
  ): Promise<ClientRequestResult<ServingAssignment>> {
    return this.assignments.create(input, decide, audit);
  }

  async updateAssignment(
    assignmentId: string,
    input: ServingAssignmentUpdateRequest,
    decide: ServingAssignmentWriteDecision,
    audit: AuditLogBuilder<ServingAssignment>
  ): Promise<ServingAssignment | null> {
    return this.assignments.update(assignmentId, input, decide, audit);
  }

  async listAvailability(
    query: ServingAvailabilityListQuery
  ): Promise<ListPage<ServingAvailabilityRecord>> {
    return this.subresources.listAvailability(query);
  }

  async createAvailability(
    input: ServingAvailabilityCreateRecord,
    decide: ServingAvailabilityWriteDecision,
    audit: AuditLogBuilder<ServingAvailabilityRecord>
  ): Promise<ClientRequestResult<ServingAvailabilityRecord>> {
    return this.subresources.createAvailability(input, decide, audit);
  }

  async listCheckIns(
    query: ServingCheckInListQuery
  ): Promise<ListPage<ServingCheckInRecord>> {
    return this.subresources.listCheckIns(query);
  }

  async upsertCheckIn(
    assignmentId: string,
    input: ServingCheckInUpsertRequest,
    decide: ServingCheckInWriteDecision,
    audit: AuditLogBuilder<ServingCheckInRecord>
  ): Promise<ServingCheckInRecord | null> {
    return this.subresources.upsertCheckIn(
      assignmentId,
      input,
      decide,
      audit
    );
  }

  private teamWhere(query: ServingListQuery) {
    const filters = [
      query.status ? eq(servingTeams.status, query.status) : undefined,
      query.query
        ? or(
            containsText(servingTeams.name, query.query),
            containsText(servingTeams.description, query.query)
          )
        : undefined
    ].filter((filter) => filter !== undefined);
    return filters.length > 0 ? and(...filters) : undefined;
  }
}
