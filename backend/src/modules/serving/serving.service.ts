import type {
  MemberListQuery,
  MemberServingAssignmentListQuery,
  MemberServingRecordListQuery,
  ServingAssignmentActionRequest,
  ServingAdminAssignmentCreateRequest,
  ServingAdminAssignmentUpdateRequest,
  ServingAssignmentListQuery,
  ServingAssignmentUpdateRequest,
  ServingAvailabilityListQuery,
  ServingAvailabilityUpsertRequest,
  ServingCheckInListQuery,
  ServingCheckInUpsertRequest,
  ServingListQuery,
  ServingRoleCreateRequest,
  ServingRoleUpdateRequest,
  ServingTeamCreateRequest,
  ServingTeamUpdateRequest
} from "@mbc/api-contracts";

import {
  heldRefusal,
  settleClientRequest
} from "../../shared/idempotency/client_request.js";
import { mapListPage } from "../../shared/pagination/list_cursor.js";
import type { MemberRepository } from "../members/member.repository.js";
import {
  servingAssignmentConflict,
  servingAssignmentNotFound,
  servingAvailabilityConflict,
  servingCheckInInvalid,
  servingCheckInReasonRequired,
  servingCreateRequestConflict,
  servingMemberNotFound,
  servingPermissionDenied,
  servingRoleInUse,
  servingRoleNotFound,
  servingTeamNotFound,
  servingTimeRangeInvalid
} from "./serving-errors.js";
import type {
  ServingAssignmentWriteContext,
  ServingAvailabilityWriteContext,
  ServingCheckInWriteContext,
  ServingRepository,
  ServingRoleWriteContext
} from "./serving.repository.js";
import {
  servingAssignmentAudit,
  servingAssignmentResponseAudit,
  servingAvailabilityAudit,
  servingCheckInAudit,
  servingRoleAudit,
  servingTeamAudit
} from "./serving_audit.js";
import {
  servingAssignmentCreateRecord,
  servingAvailabilityCreateRecord,
  servingRoleCreateRecord,
  servingTeamCreateRecord
} from "./serving_client_request.js";

/**
 * Builds the audit row of every change; the repository writes it in the
 * change's transaction, so a failed audit leaves no change. A create's
 * clientRequestId makes it idempotent: the same submission again returns the
 * record the first one made, and the same id with other details is refused
 * with idempotency_conflict.
 */
export class ServingService {
  constructor(
    private readonly repository: ServingRepository,
    private readonly memberRepository: MemberRepository
  ) {}

  async listMembers(query: MemberListQuery) {
    return mapListPage(
      await this.memberRepository.list(query),
      ({ id, displayName, email, status }) => ({
        id,
        displayName,
        email,
        status
      })
    );
  }

  listTeams(query: ServingListQuery) {
    return this.repository.listTeams(query);
  }

  async createTeam(
    input: ServingTeamCreateRequest,
    actorAdminUserId: string | null
  ) {
    const record = servingTeamCreateRecord(input);
    const result = await this.repository.createTeam(record, (team) =>
      servingTeamAudit("serving.team.create", actorAdminUserId, team)
    );
    return settleClientRequest(result, record.clientRequest, (earlier) =>
      servingCreateRequestConflict("team", { teamId: earlier.id })
    );
  }

  async updateTeam(
    teamId: string,
    input: ServingTeamUpdateRequest,
    actorAdminUserId: string | null
  ) {
    const team = await this.repository.updateTeam(teamId, input, (updated) =>
      servingTeamAudit("serving.team.update", actorAdminUserId, updated)
    );
    if (!team) {
      throw servingTeamNotFound(teamId);
    }
    return team;
  }

  listRoles(query: ServingListQuery & { teamId?: string | undefined }) {
    return this.repository.listRoles(query);
  }

  async createRole(
    input: ServingRoleCreateRequest,
    actorAdminUserId: string | null
  ) {
    const record = servingRoleCreateRecord(input);
    const result = await this.repository.createRole(record, (created) =>
      servingRoleAudit("serving.role.create", actorAdminUserId, created)
    );
    if (!result) {
      throw servingTeamNotFound(input.teamId);
    }
    return settleClientRequest(result, record.clientRequest, (earlier) =>
      servingCreateRequestConflict("role", { roleId: earlier.id })
    );
  }

  async updateRole(
    roleId: string,
    input: ServingRoleUpdateRequest,
    actorAdminUserId: string | null
  ) {
    if (input.teamId) {
      await this.requireTeam(input.teamId);
    }
    const role = await this.repository.updateRole(
      roleId,
      input,
      assertRoleWriteAllowed,
      (updated) =>
        servingRoleAudit("serving.role.update", actorAdminUserId, updated)
    );
    if (!role) {
      throw servingRoleNotFound(roleId);
    }
    return role;
  }

  listAssignments(query: ServingAssignmentListQuery) {
    return this.repository.listAssignments(query);
  }

  listAssignmentsForUser(
    userId: string,
    query: MemberServingAssignmentListQuery
  ) {
    return this.repository.listAssignmentsForUser(userId, query);
  }

  async createAssignment(
    input: ServingAdminAssignmentCreateRequest,
    actorAdminUserId: string | null
  ) {
    let member = { displayName: "", email: "" };
    const requireAllowed = await heldRefusal(async () => {
      await this.requireTeam(input.teamId);
      const role = await this.repository.getRoleById(input.roleId);
      if (!role || role.teamId !== input.teamId) {
        throw servingRoleNotFound(input.roleId);
      }
      member = await this.requireMember(input.userId);
    });
    const record = servingAssignmentCreateRecord(input, member);
    const result = await this.repository.createAssignment(
      record,
      (context) => {
        requireAllowed();
        assertAssignmentWriteAllowed(context);
      },
      (created) =>
        servingAssignmentAudit(
          "serving.assignment.create",
          actorAdminUserId,
          created
        )
    );
    return settleClientRequest(result, record.clientRequest, (earlier) =>
      servingCreateRequestConflict("assignment", { assignmentId: earlier.id })
    );
  }

  async updateAssignment(
    assignmentId: string,
    input: ServingAdminAssignmentUpdateRequest,
    actorAdminUserId: string | null
  ) {
    const existing = await this.requireAssignment(assignmentId);
    const targetTeamId = input.teamId ?? existing.teamId;
    const targetRoleId = input.roleId ?? existing.roleId;
    if (input.teamId) {
      await this.requireTeam(input.teamId);
    }
    if (input.teamId || input.roleId) {
      const role = await this.repository.getRoleById(targetRoleId);
      if (!role || role.teamId !== targetTeamId) {
        throw servingRoleNotFound(targetRoleId);
      }
    }
    const repositoryInput: ServingAssignmentUpdateRequest = { ...input };
    if (input.userId) {
      const member = await this.requireMember(input.userId);
      repositoryInput.memberDisplayName = member.displayName;
      repositoryInput.memberEmail = member.email;
    }
    const assignment = await this.repository.updateAssignment(
      assignmentId,
      repositoryInput,
      assertAssignmentWriteAllowed,
      (updated) =>
        servingAssignmentAudit(
          "serving.assignment.update",
          actorAdminUserId,
          updated
        )
    );
    if (!assignment) {
      throw servingAssignmentNotFound(assignmentId);
    }
    return assignment;
  }

  async confirmAssignment(
    assignmentId: string,
    userId: string,
    input: ServingAssignmentActionRequest
  ) {
    const updated = await this.repository.updateAssignment(
      assignmentId,
      {
        status: "confirmed",
        responseNote: input.note?.trim() ?? ""
      },
      (context) => {
        assertMemberAssignmentWriteAllowed(context, userId);
        assertAssignmentWriteAllowed(context);
      },
      (assignment) =>
        servingAssignmentResponseAudit(
          "serving.assignment.confirm",
          userId,
          assignment
        )
    );
    if (!updated) {
      throw servingAssignmentNotFound(assignmentId);
    }
    return updated;
  }

  async requestLeave(
    assignmentId: string,
    userId: string,
    input: ServingAssignmentActionRequest
  ) {
    const updated = await this.repository.updateAssignment(
      assignmentId,
      {
        status: "declined",
        responseNote: input.note?.trim() ?? ""
      },
      (context) => {
        assertMemberAssignmentWriteAllowed(context, userId);
        assertAssignmentWriteAllowed(context);
      },
      (assignment) =>
        servingAssignmentResponseAudit(
          "serving.assignment.leave_request",
          userId,
          assignment
        )
    );
    if (!updated) {
      throw servingAssignmentNotFound(assignmentId);
    }
    return updated;
  }

  listAvailability(query: ServingAvailabilityListQuery) {
    return this.repository.listAvailability(query);
  }

  async createAvailability(
    userId: string,
    input: ServingAvailabilityUpsertRequest,
    actorUserId: string | null
  ) {
    await this.requireMember(userId);
    const record = servingAvailabilityCreateRecord(userId, input);
    const result = await this.repository.createAvailability(
      record,
      assertAvailabilityWriteAllowed,
      (created) => servingAvailabilityAudit(actorUserId, created)
    );
    return settleClientRequest(result, record.clientRequest, (earlier) =>
      servingCreateRequestConflict("availability", { recordId: earlier.id })
    );
  }

  listAvailabilityForUser(userId: string, query: MemberServingRecordListQuery) {
    return this.repository.listAvailability({ ...query, userId });
  }

  listCheckIns(query: ServingCheckInListQuery) {
    return this.repository.listCheckIns(query);
  }

  listCheckInsForUser(userId: string, query: MemberServingRecordListQuery) {
    return this.repository.listCheckIns({ ...query, userId });
  }

  async checkInAssignment(
    assignmentId: string,
    userId: string,
    input: ServingCheckInUpsertRequest
  ) {
    if (input.status !== "checked_in" || input.checkedInAt !== undefined) {
      throw servingCheckInInvalid(assignmentId);
    }
    const checkIn = await this.repository.upsertCheckIn(
      assignmentId,
      { ...input, status: "checked_in", checkedInAt: undefined },
      (context) => {
        if (context.assignment.userId !== userId) {
          throw servingPermissionDenied(assignmentId);
        }
        assertAssignmentCanCheckIn(context);
        if (context.current?.status === "missed") {
          throw servingCheckInInvalid(assignmentId);
        }
      },
      (record) => servingCheckInAudit(userId, record)
    );
    if (!checkIn) {
      throw servingAssignmentNotFound(assignmentId);
    }
    return checkIn;
  }

  async adminCheckInAssignment(
    assignmentId: string,
    input: ServingCheckInUpsertRequest,
    actorAdminUserId: string | null
  ) {
    const checkIn = await this.repository.upsertCheckIn(
      assignmentId,
      input,
      (context) => {
        assertAssignmentCanCheckIn(context);
        assertCheckInCorrectionHasReason(context, input);
      },
      (record) => servingCheckInAudit(actorAdminUserId, record)
    );
    if (!checkIn) {
      throw servingAssignmentNotFound(assignmentId);
    }
    return checkIn;
  }

  private async requireTeam(teamId: string) {
    const team = await this.repository.getTeamById(teamId);
    if (!team) {
      throw servingTeamNotFound(teamId);
    }
    return team;
  }

  private async requireAssignment(assignmentId: string) {
    const assignment = await this.repository.getAssignmentById(assignmentId);
    if (!assignment) {
      throw servingAssignmentNotFound(assignmentId);
    }
    return assignment;
  }

  private async requireMember(userId: string) {
    const member = await this.memberRepository.getById(userId);
    if (!member) {
      throw servingMemberNotFound(userId);
    }
    return member;
  }
}

function assertAssignmentWriteAllowed(context: ServingAssignmentWriteContext) {
  if (context.nextRoleTeamId !== context.nextTeamId) {
    throw servingRoleNotFound(context.nextRoleId);
  }
  assertValidTimeRange(
    context.next.startsAt,
    context.next.endsAt,
    "assignment"
  );
  if (context.conflictingAssignmentIds.length > 0) {
    throw servingAssignmentConflict(
      context.next.id,
      context.conflictingAssignmentIds
    );
  }
}

function assertRoleWriteAllowed(context: ServingRoleWriteContext) {
  if (!context.nextTeamExists) {
    throw servingTeamNotFound(context.nextTeamId);
  }
  if (
    context.nextTeamId !== context.currentTeamId &&
    context.assignmentIds.length > 0
  ) {
    throw servingRoleInUse(context.roleId, context.assignmentIds);
  }
}

function assertMemberAssignmentWriteAllowed(
  context: ServingAssignmentWriteContext,
  userId: string
) {
  if (!context.current || context.current.userId !== userId) {
    throw servingPermissionDenied(context.next.id);
  }
  if (
    context.current.status === "cancelled" ||
    context.current.status === "covered"
  ) {
    throw servingAssignmentConflict(context.next.id);
  }
}

function assertAvailabilityWriteAllowed(
  context: ServingAvailabilityWriteContext
) {
  assertValidTimeRange(context.startsAt, context.endsAt, "availability");
  if (context.conflictingRecordIds.length > 0) {
    throw servingAvailabilityConflict(context.conflictingRecordIds);
  }
}

function assertValidTimeRange(
  startsAt: string,
  endsAt: string | null,
  resourceType: "assignment" | "availability"
) {
  if (endsAt && new Date(endsAt).getTime() <= new Date(startsAt).getTime()) {
    throw servingTimeRangeInvalid(resourceType);
  }
}

function assertAssignmentCanCheckIn(context: ServingCheckInWriteContext) {
  if (!["scheduled", "confirmed"].includes(context.assignment.status)) {
    throw servingCheckInInvalid(context.assignment.id);
  }
}

function assertCheckInCorrectionHasReason(
  context: ServingCheckInWriteContext,
  input: ServingCheckInUpsertRequest
) {
  const correctsExistingState =
    context.current !== null &&
    (context.current.status !== input.status ||
      input.checkedInAt !== undefined);
  if (correctsExistingState && input.note.trim().length === 0) {
    throw servingCheckInReasonRequired(context.assignment.id);
  }
}
