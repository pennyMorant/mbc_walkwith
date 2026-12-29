import type {
  GroupApplicationListQuery,
  GroupApplicationRequest,
  GroupApplicationReviewRequest,
  GroupApplicationWithdrawalRequest,
  GroupAttendanceSaveRequest,
  GroupMaterialAssignmentCreateRequest,
  GroupMaterialAssignmentListQuery,
  GroupMaterialAssignmentUpdateRequest,
  GroupMaterialType,
  GroupMeetingListQuery,
  GroupMembershipAddRequest,
  GroupMembershipListQuery,
  GroupMembershipUpdateRequest,
  MinistryGroupCreateRequest,
  MinistryGroupListQuery,
  MinistryGroupUpdateRequest,
  MinistryGroupStatus
} from "@mbc/api-contracts";

import {
  heldRefusal,
  settleClientRequest
} from "../../shared/idempotency/client_request.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import {
  groupApplicationDuplicate,
  groupApplicationNotFound,
  groupApplicationTransitionInvalid,
  groupAttendanceInvalid,
  groupCapacityBelowMemberCount,
  groupCapacityFull,
  groupCreateRequestConflict,
  groupMemberProjectionNotFound,
  groupMembershipNotFound,
  groupMaterialAssignmentNotFound,
  groupMaterialCreateRequestConflict,
  groupMaterialReferenceNotFound,
  groupNotFound,
  groupNotOpen,
  groupStatusTransitionInvalid
} from "./group-errors.js";
import type {
  GroupApplicationTransitionAttempt,
  GroupApplicationTransitionInput,
  GroupMembershipTransitionInput,
  GroupRepository,
  GroupUpdateValidator
} from "./group.repository.js";
import {
  groupApplicationAudit,
  groupAttendanceAudit,
  groupCreateAudit,
  groupMaterialAudit,
  groupMembershipAudit,
  groupUpdateAudit
} from "./group_audit.js";
import {
  groupCreateRecord,
  groupMaterialCreateRecord
} from "./group_client_request.js";
import { isInGroup } from "./group_member_projection.js";
import type { GroupMaterialDirectory } from "./group_material_directory.js";

/**
 * Every change is audited in the change's transaction: the service builds the
 * audit row and the repository writes it there, so a failed audit leaves no
 * change and the retry audits the change it makes, instead of finding it done
 * and auditing a duplicate. A real duplicate (the same intent again) is
 * audited as one. The clientRequestId of a new group or material makes its
 * create idempotent: the same submission again returns the record the first one
 * made, and the same id with other details is refused with idempotency_conflict.
 */
export class GroupService {
  constructor(
    private readonly repository: GroupRepository,
    private readonly materialDirectory: GroupMaterialDirectory
  ) {}

  list(query: MinistryGroupListQuery) {
    return this.repository.list(query);
  }

  listVisible(query: MinistryGroupListQuery, userId: string | null) {
    const visibleQuery = { ...query, status: "active" as const };
    return userId
      ? this.repository.listForMember(visibleQuery, userId)
      : this.repository.listForPublic(visibleQuery);
  }

  listMine(userId: string) {
    return this.repository.listMine(userId);
  }

  async getVisibleById(id: string, userId: string | null) {
    const group = userId
      ? await this.repository.getByIdForMember(id, userId)
      : await this.repository.getByIdForPublic(id);
    if (!group || group.status !== "active") {
      throw groupNotFound(id);
    }
    return group;
  }

  async create(
    input: MinistryGroupCreateRequest,
    actorAdminUserId: string | null
  ) {
    const record = groupCreateRecord(input);
    const result = await this.repository.create(record, (group) =>
      groupCreateAudit(actorAdminUserId, group)
    );
    return settleClientRequest(result, record.clientRequest, (earlier) =>
      groupCreateRequestConflict(earlier.id)
    );
  }

  async update(
    id: string,
    input: MinistryGroupUpdateRequest,
    actorAdminUserId: string | null
  ) {
    const validate: GroupUpdateValidator = (context) => {
      const nextStatus = input.status ?? context.group.status;
      if (
        !transitionAllowed(
          groupStatusTransitions,
          context.group.status,
          nextStatus
        )
      ) {
        throw groupStatusTransitionInvalid(id, context.group.status, nextStatus);
      }
      if (
        input.capacity !== undefined &&
        input.capacity !== null &&
        input.capacity < context.activeMemberCount
      ) {
        throw groupCapacityBelowMemberCount(
          id,
          input.capacity,
          context.activeMemberCount
        );
      }
    };
    const group = await this.repository.update(id, input, validate, (attempt) =>
      groupUpdateAudit(actorAdminUserId, attempt)
    );
    if (!group) {
      throw groupNotFound(id);
    }
    return group;
  }

  async listApplications(
    groupId: string,
    query: GroupApplicationListQuery
  ) {
    await this.requireGroup(groupId);
    return this.repository.listApplications(groupId, query);
  }

  async applyToGroup(
    groupId: string,
    user: { id: string; displayName: string; email: string },
    input: GroupApplicationRequest
  ) {
    const attempt = await this.repository.submitApplication(
      {
        groupId,
        userId: user.id,
        memberDisplayName: user.displayName,
        memberEmail: user.email,
        note: input.note?.trim() ?? ""
      },
      (context) => {
        if (
          context.groupStatus !== "active" ||
          !applicationVisibilities.has(context.visibility)
        ) {
          throw groupNotOpen(groupId);
        }
        if (
          context.membershipStatus === "active" ||
          context.membershipStatus === "leader"
        ) {
          throw groupApplicationDuplicate(groupId);
        }
        if (
          context.capacity !== null &&
          context.activeMemberCount >= context.capacity
        ) {
          throw groupCapacityFull(groupId, context.capacity);
        }
      },
      ({ application, created }) =>
        groupApplicationAudit(
          created ? "group.application.submit" : "group.application.duplicate",
          user.id,
          application
        )
    );
    if (!attempt) {
      throw groupNotFound(groupId);
    }
    return attempt;
  }

  async reviewApplication(
    groupId: string,
    applicationId: string,
    input: GroupApplicationReviewRequest,
    actorAdminUserId: string | null
  ) {
    return this.transitionApplication(
      { groupId, applicationId, status: input.status },
      ({ application, changed }) =>
        groupApplicationAudit(
          changed
            ? "group.application.review"
            : "group.application.review_duplicate",
          actorAdminUserId,
          application
        )
    );
  }

  async withdrawApplication(
    groupId: string,
    applicationId: string,
    userId: string,
    input: GroupApplicationWithdrawalRequest
  ) {
    return this.transitionApplication(
      { groupId, applicationId, status: input.status, expectedUserId: userId },
      ({ application, changed }) =>
        groupApplicationAudit(
          changed
            ? "group.application.withdraw"
            : "group.application.withdraw_duplicate",
          userId,
          application
        )
    );
  }

  private async transitionApplication(
    input: GroupApplicationTransitionInput,
    audit: AuditLogBuilder<GroupApplicationTransitionAttempt>
  ) {
    const attempt = await this.repository.transitionApplication(
      input,
      (context) => {
        if (context.currentStatus === context.nextStatus) {
          return;
        }
        if (context.currentStatus !== "submitted") {
          throw groupApplicationTransitionInvalid(
            input.groupId,
            input.applicationId,
            context.currentStatus,
            context.nextStatus
          );
        }
        if (context.nextStatus === "approved") {
          if (context.groupStatus !== "active") {
            throw groupNotOpen(input.groupId);
          }
          if (
            context.capacity !== null &&
            context.activeMemberCount >= context.capacity &&
            !isInGroup(context.membershipStatus)
          ) {
            throw groupCapacityFull(input.groupId, context.capacity);
          }
          if (!context.memberExists) {
            throw groupMemberProjectionNotFound(
              input.groupId,
              context.userId
            );
          }
        }
      },
      audit
    );
    if (!attempt) {
      throw groupApplicationNotFound(input.groupId, input.applicationId);
    }
    return attempt;
  }

  async listMaterialAssignments(
    groupId: string,
    query: GroupMaterialAssignmentListQuery
  ) {
    await this.requireGroup(groupId);
    return this.repository.listMaterialAssignments(groupId, query);
  }

  async listMaterialAssignmentsForMember(
    groupId: string,
    userId: string,
    query: GroupMaterialAssignmentListQuery
  ) {
    const membership = await this.repository.getMembershipStatus(
      groupId,
      userId
    );
    if (membership !== "active" && membership !== "leader") {
      throw groupNotFound(groupId);
    }
    return this.repository.listMaterialAssignments(groupId, query);
  }

  async listMemberships(groupId: string, query: GroupMembershipListQuery) {
    await this.requireGroup(groupId);
    return this.repository.listMemberships(groupId, query);
  }

  async addMember(
    groupId: string,
    input: GroupMembershipAddRequest,
    actorAdminUserId: string | null
  ) {
    return this.transitionMembership(
      groupId,
      input.userId,
      { status: "active", add: true },
      actorAdminUserId
    );
  }

  async updateMembership(
    groupId: string,
    userId: string,
    input: GroupMembershipUpdateRequest,
    actorAdminUserId: string | null
  ) {
    return this.transitionMembership(groupId, userId, input, actorAdminUserId);
  }

  private async transitionMembership(
    groupId: string,
    userId: string,
    input: GroupMembershipTransitionInput,
    actorAdminUserId: string | null
  ) {
    await this.requireGroup(groupId);
    const attempt = await this.repository.transitionMembership(
      groupId,
      userId,
      input,
      (context) => {
        const wasActive = isInGroup(context.currentStatus);
        const willBeActive = isInGroup(context.nextStatus);
        if (!wasActive && willBeActive) {
          if (context.groupStatus !== "active") {
            throw groupNotOpen(groupId);
          }
          if (
            context.capacity !== null &&
            context.activeMemberCount >= context.capacity
          ) {
            throw groupCapacityFull(groupId, context.capacity);
          }
        }
        if (!context.memberExists) {
          throw groupMemberProjectionNotFound(groupId, userId);
        }
      },
      (attempt) => groupMembershipAudit(actorAdminUserId, attempt)
    );
    if (!attempt) {
      throw groupMembershipNotFound(groupId, userId);
    }
    return attempt;
  }

  async createMaterialAssignment(
    groupId: string,
    input: GroupMaterialAssignmentCreateRequest,
    actorAdminUserId: string | null
  ) {
    await this.requireGroup(groupId);
    const record = groupMaterialCreateRecord(input);
    const result = await this.repository.createMaterialAssignment(
      groupId,
      record,
      await heldRefusal(() =>
        this.requireMaterialReference(input.materialType, input.materialId)
      ),
      (material) =>
        groupMaterialAudit("group.material.assign", actorAdminUserId, material)
    );
    return settleClientRequest(result, record.clientRequest, (earlier) =>
      groupMaterialCreateRequestConflict(groupId, earlier.id)
    );
  }

  async updateMaterialAssignment(
    groupId: string,
    assignmentId: string,
    input: GroupMaterialAssignmentUpdateRequest,
    actorAdminUserId: string | null
  ) {
    await this.requireGroup(groupId);
    const existing = await this.repository.getMaterialAssignment(
      groupId,
      assignmentId
    );
    if (!existing) {
      throw groupMaterialAssignmentNotFound(groupId, assignmentId);
    }
    let change = input;
    if (input.materialType !== undefined || input.materialId !== undefined) {
      // Type and id are saved as the pair checked here, never one of them
      // next to what another admin saved meanwhile.
      const materialType = input.materialType ?? existing.materialType;
      const materialId = input.materialId ?? existing.materialId;
      await this.requireMaterialReference(materialType, materialId);
      change = { ...input, materialType, materialId };
    }
    const assignment = await this.repository.updateMaterialAssignment(
      groupId,
      assignmentId,
      change,
      (updated) =>
        groupMaterialAudit("group.material.update", actorAdminUserId, updated)
    );
    if (!assignment) {
      throw groupMaterialAssignmentNotFound(groupId, assignmentId);
    }
    return assignment;
  }

  async listMeetings(groupId: string, query: GroupMeetingListQuery) {
    await this.requireGroup(groupId);
    return this.repository.listMeetings(groupId, query);
  }

  async getAttendance(groupId: string, date: string) {
    await this.requireGroup(groupId);
    return this.repository.getAttendance(groupId, date);
  }

  async saveAttendance(
    groupId: string,
    date: string,
    input: GroupAttendanceSaveRequest,
    actorAdminUserId: string | null
  ) {
    const result = await this.repository.saveAttendance(
      groupId,
      date,
      input.presentUserIds,
      (saved) => groupAttendanceAudit(actorAdminUserId, groupId, saved)
    );
    if (!result) {
      throw groupNotFound(groupId);
    }
    if ("unknownUserId" in result) {
      throw groupAttendanceInvalid(groupId, result.unknownUserId);
    }
    return result;
  }

  private async requireGroup(groupId: string) {
    const group = await this.repository.getById(groupId);
    if (!group) {
      throw groupNotFound(groupId);
    }
    return group;
  }

  private async requireMaterialReference(
    materialType: GroupMaterialType,
    materialId: string
  ) {
    if (!(await this.materialDirectory.exists(materialType, materialId))) {
      throw groupMaterialReferenceNotFound(materialType, materialId);
    }
  }
}

const applicationVisibilities = new Set(["public", "members"]);

const groupStatusTransitions: ReadonlyMap<
  MinistryGroupStatus,
  ReadonlySet<MinistryGroupStatus>
> = new Map([
  ["draft", new Set(["active", "archived"])],
  ["active", new Set(["paused", "archived"])],
  ["paused", new Set(["active", "archived"])],
  ["archived", new Set()]
]);

function transitionAllowed<T extends string>(
  transitions: ReadonlyMap<T, ReadonlySet<T>>,
  from: T,
  to: T
) {
  return from === to || transitions.get(from)?.has(to) === true;
}
