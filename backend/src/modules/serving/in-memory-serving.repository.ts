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
import { randomUUID } from "node:crypto";

import type { ClientRequestResult } from "../../shared/idempotency/client_request.js";
import { InMemoryClientRequests } from "../../shared/idempotency/in_memory_client_requests.js";
import {
  pageAfterListCursor,
  type ListPage
} from "../../shared/pagination/list_cursor.js";
import type {
  AuditLogBuilder,
  AuditLogWriter
} from "../audit/audit.repository.js";
import {
  rememberEntries,
  withDeferredAudit
} from "../audit/deferred_audit_writer.js";
import { InMemoryServingAssignmentStore } from "./in_memory_serving_assignment_store.js";
import {
  inMemoryServingAssignmentSeed,
  inMemoryServingRoleSeed,
  inMemoryServingTeamSeed
} from "./in_memory_serving_seed.js";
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
import {
  assignmentScheduleState,
  availabilityConflictIds
} from "./serving_schedule_rules.js";

export class InMemoryServingRepository implements ServingRepository {
  private teams = new Map<string, ServingTeam>(
    inMemoryServingTeamSeed.map((team) => [team.id, team])
  );
  private roles = new Map<string, ServingRole>(
    inMemoryServingRoleSeed.map((role) => [role.id, role])
  );
  private assignments = new Map<string, ServingAssignment>(
    inMemoryServingAssignmentSeed.map((assignment) => [assignment.id, assignment])
  );
  private checkIns = new Map<string, ServingCheckInRecord>();
  private readonly assignmentStore = new InMemoryServingAssignmentStore(
    this.teams,
    this.roles,
    this.assignments,
    this.checkIns
  );
  private availability = new Map<string, ServingAvailabilityRecord>();
  private clientRequests = new InMemoryClientRequests();

  constructor(private readonly audit: AuditLogWriter) {}

  async listTeams(query: ServingListQuery): Promise<ServingTeam[]> {
    return this.filterTeams(query).slice(0, query.limit);
  }

  async getTeamById(teamId: string): Promise<ServingTeam | null> {
    return this.teams.get(teamId) ?? null;
  }

  async createTeam(
    input: ServingTeamCreateRecord,
    audit: AuditLogBuilder<ServingTeam>
  ): Promise<ClientRequestResult<ServingTeam>> {
    const { clientRequest, ...details } = input;
    const now = new Date().toISOString();
    const team: ServingTeam = {
      id: randomUUID(),
      ...details,
      createdAt: now,
      updatedAt: now
    };
    return this.clientRequests.createOnce(
      "team",
      clientRequest,
      this.teams,
      team.id,
      () =>
        this.auditedChange(this.teams, team.id, audit, () => {
          this.teams.set(team.id, team);
          return team;
        })
    );
  }

  async updateTeam(
    teamId: string,
    input: ServingTeamUpdateRequest,
    audit: AuditLogBuilder<ServingTeam>
  ): Promise<ServingTeam | null> {
    const existing = this.teams.get(teamId);
    if (!existing) {
      return null;
    }
    const updated: ServingTeam = {
      ...existing,
      name: input.name?.trim() ?? existing.name,
      description:
        input.description === undefined
          ? existing.description
          : input.description.trim(),
      status: input.status ?? existing.status,
      updatedAt: new Date().toISOString()
    };
    return this.auditedChange(this.teams, teamId, audit, () => {
      this.teams.set(teamId, updated);
      return updated;
    });
  }

  async listRoles(
    query: ServingListQuery & { teamId?: string | undefined }
  ): Promise<ServingRole[]> {
    return this.filterRoles(query).slice(0, query.limit);
  }

  async getRoleById(roleId: string): Promise<ServingRole | null> {
    return this.roles.get(roleId) ?? null;
  }

  async createRole(
    input: ServingRoleCreateRecord,
    audit: AuditLogBuilder<ServingRole>
  ): Promise<ClientRequestResult<ServingRole> | null> {
    if (!this.teams.has(input.teamId)) {
      return null;
    }
    const { clientRequest, ...details } = input;
    const now = new Date().toISOString();
    const role: ServingRole = {
      id: randomUUID(),
      ...details,
      createdAt: now,
      updatedAt: now
    };
    return this.clientRequests.createOnce(
      "role",
      clientRequest,
      this.roles,
      role.id,
      () =>
        this.auditedChange(this.roles, role.id, audit, () => {
          this.roles.set(role.id, role);
          return role;
        })
    );
  }

  async updateRole(
    roleId: string,
    input: ServingRoleUpdateRequest,
    decide: ServingRoleWriteDecision,
    audit: AuditLogBuilder<ServingRole>
  ): Promise<ServingRole | null> {
    const existing = this.roles.get(roleId);
    if (!existing) {
      return null;
    }
    const nextTeamId = input.teamId ?? existing.teamId;
    decide({
      roleId,
      currentTeamId: existing.teamId,
      nextTeamId,
      nextTeamExists: this.teams.has(nextTeamId),
      assignmentIds: [...this.assignments.values()]
        .filter((assignment) => assignment.roleId === roleId)
        .map((assignment) => assignment.id)
    });
    const updated: ServingRole = {
      ...existing,
      teamId: nextTeamId,
      name: input.name?.trim() ?? existing.name,
      description:
        input.description === undefined
          ? existing.description
          : input.description.trim(),
      status: input.status ?? existing.status,
      updatedAt: new Date().toISOString()
    };
    return this.auditedChange(this.roles, roleId, audit, () => {
      this.roles.set(roleId, updated);
      return updated;
    });
  }

  async listAssignments(
    query: ServingAssignmentListQuery
  ): Promise<ListPage<ServingAssignment>> {
    return this.assignmentStore.list(query);
  }

  async listAssignmentsForUser(
    userId: string,
    query: MemberServingAssignmentListQuery
  ): Promise<ListPage<ServingAssignment>> {
    return this.assignmentStore.listForUser(userId, query);
  }

  async getAssignmentById(
    assignmentId: string
  ): Promise<ServingAssignment | null> {
    return this.assignmentStore.get(assignmentId);
  }

  async createAssignment(
    input: ServingAssignmentCreateRecord,
    decide: ServingAssignmentWriteDecision,
    audit: AuditLogBuilder<ServingAssignment>
  ): Promise<ClientRequestResult<ServingAssignment>> {
    const id = randomUUID();
    return this.clientRequests.createOnce(
      "assignment",
      input.clientRequest,
      this.assignments,
      id,
      () =>
        this.auditedChange(this.assignments, id, audit, () =>
          this.assignmentStore.create(id, input, decide)
        )
    );
  }

  async updateAssignment(
    assignmentId: string,
    input: ServingAssignmentUpdateRequest,
    decide: ServingAssignmentWriteDecision,
    audit: AuditLogBuilder<ServingAssignment>
  ): Promise<ServingAssignment | null> {
    const restoreCheckIn = rememberEntries(
      this.checkIns,
      (_, key) => key === assignmentId
    );
    return this.auditedChange(
      this.assignments,
      assignmentId,
      audit,
      () => this.assignmentStore.update(assignmentId, input, decide),
      restoreCheckIn
    );
  }

  async listAvailability(
    query: ServingAvailabilityListQuery
  ): Promise<ListPage<ServingAvailabilityRecord>> {
    const from = query.from ? new Date(query.from).getTime() : null;
    const to = query.to ? new Date(query.to).getTime() : null;
    const records = [...this.availability.values()].filter((record) => {
      if (query.userId && record.userId !== query.userId) {
        return false;
      }
      if (query.status && record.status !== query.status) {
        return false;
      }
      const startsAt = new Date(record.startsAt).getTime();
      if (from !== null && startsAt < from) {
        return false;
      }
      if (to !== null && startsAt > to) {
        return false;
      }
      return true;
    });
    return pageAfterListCursor(
      records,
      (record) => ({ at: record.startsAt, id: record.id }),
      query,
      "oldest_first"
    );
  }

  async createAvailability(
    input: ServingAvailabilityCreateRecord,
    decide: ServingAvailabilityWriteDecision,
    audit: AuditLogBuilder<ServingAvailabilityRecord>
  ): Promise<ClientRequestResult<ServingAvailabilityRecord>> {
    const { clientRequest, ...details } = input;
    const now = new Date().toISOString();
    const record: ServingAvailabilityRecord = {
      id: randomUUID(),
      ...details,
      createdAt: now,
      updatedAt: now
    };
    return this.clientRequests.createOnce(
      `availability:${input.userId}`,
      clientRequest,
      this.availability,
      record.id,
      () =>
        this.auditedChange(this.availability, record.id, audit, () => {
          decide({
            userId: record.userId,
            startsAt: record.startsAt,
            endsAt: record.endsAt,
            conflictingRecordIds: availabilityConflictIds(
              [...this.availability.values()],
              record
            )
          });
          this.availability.set(record.id, record);
          return record;
        })
    );
  }

  async listCheckIns(
    query: ServingCheckInListQuery
  ): Promise<ListPage<ServingCheckInRecord>> {
    const records = [...this.checkIns.values()].filter((record) => {
      if (query.assignmentId && record.assignmentId !== query.assignmentId) {
        return false;
      }
      if (query.userId && record.userId !== query.userId) {
        return false;
      }
      if (query.status && record.status !== query.status) {
        return false;
      }
      return true;
    });
    return pageAfterListCursor(
      records,
      (record) => ({ at: record.updatedAt, id: record.id }),
      query
    );
  }

  async upsertCheckIn(
    assignmentId: string,
    input: ServingCheckInUpsertRequest,
    decide: ServingCheckInWriteDecision,
    audit: AuditLogBuilder<ServingCheckInRecord>
  ): Promise<ServingCheckInRecord | null> {
    const assignment = this.assignments.get(assignmentId);
    if (!assignment) {
      return null;
    }
    const existing = this.checkIns.get(assignmentId);
    decide({
      assignment: assignmentScheduleState(assignment),
      current: existing ?? null,
      nextStatus: input.status
    });
    const now = new Date().toISOString();
    const record: ServingCheckInRecord = {
      id: existing?.id ?? randomUUID(),
      assignmentId,
      userId: assignment.userId,
      status: input.status,
      checkedInAt:
        input.status === "checked_in"
          ? input.checkedInAt === undefined || input.checkedInAt === null
            ? (existing?.checkedInAt ?? now)
            : input.checkedInAt
          : null,
      note: input.note.trim(),
      createdAt: existing?.createdAt ?? now,
      updatedAt: now
    };
    return this.auditedChange(this.checkIns, assignmentId, audit, () => {
      this.checkIns.set(assignmentId, record);
      return record;
    });
  }

  // Like the Postgres transaction: the audit row of a change to one entry is
  // written only once it succeeded, and a failed change or audit undoes it.
  private auditedChange<V, T, R extends T | null>(
    entries: Map<string, V>,
    id: string,
    audit: AuditLogBuilder<T>,
    change: () => R,
    restoreRelated: () => void = () => undefined
  ): Promise<R> {
    const restore = rememberEntries(entries, (_, key) => key === id);
    return withDeferredAudit(
      this.audit,
      async (writer) => {
        const result = change();
        if (result) {
          await writer.record(audit(result));
        }
        return result;
      },
      () => {
        restore();
        restoreRelated();
      }
    );
  }

  private filterTeams(query: ServingListQuery) {
    const needle = query.query?.trim().toLowerCase();
    return [...this.teams.values()]
      .filter((team) => {
        if (query.status && team.status !== query.status) {
          return false;
        }
        return needle
          ? [team.name, team.description].join(" ").toLowerCase().includes(needle)
          : true;
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  private filterRoles(query: ServingListQuery & { teamId?: string | undefined }) {
    const needle = query.query?.trim().toLowerCase();
    return [...this.roles.values()]
      .filter((role) => {
        if (query.teamId && role.teamId !== query.teamId) {
          return false;
        }
        if (query.status && role.status !== query.status) {
          return false;
        }
        return needle
          ? [role.name, role.description].join(" ").toLowerCase().includes(needle)
          : true;
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
}
