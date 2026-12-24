import type {
  AdminRole,
  AdminUser,
  CareFollowUpCreateRequest,
  CareRequestAdmin,
  CareRequestCreateRequest,
  CareRequestListQuery,
  CareRequestUpdateRequest,
  MemberCareRequestListQuery
} from "@mbc/api-contracts";

import {
  clientRequest,
  settleClientRequest
} from "../../shared/idempotency/client_request.js";
import {
  careFollowUpAudits,
  careRequestSubmitAudit,
  careRequestUpdateAudit
} from "./care_audit.js";
import {
  careAssigneeInvalid,
  careFollowUpRequestConflict,
  carePrivacyDenied,
  careRequestNotFound,
  careRequestStateConflict,
  careRequestSubmissionConflict
} from "./care_errors.js";
import type { CareRepository } from "./care.repository.js";
import { shouldAdvanceCareRequestForFollowUp } from "./care_status_rules.js";

export class CareService {
  constructor(
    private readonly repository: CareRepository,
    private readonly adminDirectory: CareAdminDirectory
  ) {}

  async listAssignees() {
    const users = await this.adminDirectory.listActiveUsersWithPermission(
      "care:manage"
    );
    return users.map(({ id, name }) => ({ id, name }));
  }

  async listForAdmin(query: CareRequestListQuery, actor: CareAdminActor) {
    const requests = canViewAllCareRequests(actor)
      ? await this.repository.list(query)
      : await this.repository.list({
          ...query,
          limit: maxCareRequestListLimit
        });
    return requests
      .filter((request) => canAccessCareRequest(actor, request))
      .slice(0, query.limit);
  }

  listForUser(userId: string, query: MemberCareRequestListQuery) {
    return this.repository.listForUser(userId, query);
  }

  /**
   * A member's care request, audited in its transaction. Its
   * clientRequestId makes it idempotent for the member: the same submission
   * again (a retry after a lost answer, a second tap) writes and audits
   * nothing and returns the request the first one made, as the member reads
   * it now. The same id with other details is refused with
   * idempotency_conflict.
   */
  async createForMember(
    user: { id: string; displayName: string; email: string },
    input: CareRequestCreateRequest
  ) {
    const { clientRequestId, ...requested } = input;
    const details = {
      title: requested.title.trim(),
      body: requested.body.trim(),
      privacyLevel: requested.privacyLevel
    };
    const submission = clientRequest(clientRequestId, details);
    const result = await this.repository.create(
      {
        ...details,
        userId: user.id,
        memberDisplayName: user.displayName,
        memberEmail: user.email,
        clientRequest: submission
      },
      careRequestSubmitAudit
    );
    return settleClientRequest(result, submission, (earlier) =>
      careRequestSubmissionConflict(earlier.id)
    );
  }

  async getForMember(id: string, userId: string) {
    const request = await this.repository.getById(id);
    if (!request) {
      throw careRequestNotFound(id);
    }
    if (request.userId !== userId) {
      throw carePrivacyDenied(id);
    }
    return toSummary(request);
  }

  /** An admin's update of a care request, audited in its transaction. */
  async updateForAdmin(
    id: string,
    input: CareRequestUpdateRequest,
    actor: CareAdminActor
  ) {
    const existing = await this.requireRequest(id);
    assertAdminCanAccessCareRequest(actor, existing);
    if (
      input.privacyLevel === "admin_restricted" &&
      !canUseAdminRestrictedCare(actor)
    ) {
      throw carePrivacyDenied(id);
    }
    const normalizedInput = await this.normalizeAdminUpdate(input, existing);
    const request = await this.repository.update(
      id,
      normalizedInput,
      existing.version,
      (change) => careRequestUpdateAudit(actor.id, change)
    );
    if (!request) {
      return this.throwWriteConflict(id, actor);
    }
    assertAdminCanAccessCareRequest(actor, request);
    return request;
  }

  async listFollowUpsForAdmin(
    careRequestId: string,
    actor: CareAdminActor
  ) {
    const request = await this.requireRequest(careRequestId);
    assertAdminCanAccessCareRequest(actor, request);
    return this.repository.listFollowUps(careRequestId);
  }

  /**
   * An admin's follow-up, audited in its transaction with the request's
   * status change when a completed follow-up advances it. Its
   * clientRequestId makes it idempotent: the same request again (a retry
   * after a lost answer, a second click) returns the follow-up the first
   * one added, without checking the care request's version, writing or
   * auditing; so the retry succeeds although the first one advanced the
   * request. The same id with another follow-up is refused with
   * idempotency_conflict. The admin must still be able to see the request.
   */
  async createFollowUpForAdmin(
    careRequestId: string,
    actor: CareAdminActor,
    input: CareFollowUpCreateRequest
  ) {
    const request = await this.requireRequest(careRequestId);
    assertAdminCanAccessCareRequest(actor, request);
    const { clientRequestId, ...followUpInput } = input;
    const submission = clientRequest(clientRequestId, {
      note: input.note.trim(),
      status: input.status,
      plannedAt: canonicalTime(input.plannedAt),
      completedAt: canonicalTime(input.completedAt)
    });
    const shouldAdvance = shouldAdvanceCareRequestForFollowUp(
      input.status,
      request.status
    );
    const result = await this.repository.createFollowUp(
      {
        ...followUpInput,
        careRequestId,
        authorAdminUserId: actor.id,
        authorName: actor.name,
        clientRequest: submission
      },
      request.version,
      shouldAdvance
        ? {
            expectedStatus: request.status,
            nextStatus: "in_progress"
          }
        : undefined,
      (attempt) => careFollowUpAudits(actor.id, attempt)
    );
    if (!result) {
      return this.throwWriteConflict(careRequestId, actor);
    }
    return settleClientRequest(result, submission, (earlier) =>
      careFollowUpRequestConflict(careRequestId, earlier.id)
    );
  }

  private async requireRequest(careRequestId: string) {
    const request = await this.repository.getById(careRequestId);
    if (!request) {
      throw careRequestNotFound(careRequestId);
    }
    return request;
  }

  private async throwWriteConflict(
    careRequestId: string,
    actor: CareAdminActor
  ): Promise<never> {
    const current = await this.repository.getById(careRequestId);
    if (!current) {
      throw careRequestNotFound(careRequestId);
    }
    assertAdminCanAccessCareRequest(actor, current);
    throw careRequestStateConflict(current);
  }

  private async normalizeAdminUpdate(
    input: CareRequestUpdateRequest,
    existing: CareRequestAdmin
  ) {
    if (input.assigneeAdminUserId === undefined) {
      return input;
    }
    if (input.assigneeAdminUserId === null) {
      return { ...input, assigneeName: "" };
    }
    if (input.assigneeAdminUserId === existing.assigneeAdminUserId) {
      return { ...input, assigneeName: existing.assigneeName };
    }
    const assignee = await this.adminDirectory.findActiveUserWithPermission(
      input.assigneeAdminUserId,
      "care:manage"
    );
    if (!assignee) {
      throw careAssigneeInvalid(input.assigneeAdminUserId);
    }
    return { ...input, assigneeName: assignee.name };
  }
}

/** An instant as one string, however the request wrote it. */
function canonicalTime(value: string | null | undefined) {
  return value ? new Date(value).toISOString() : null;
}

function toSummary(request: Awaited<ReturnType<CareRepository["getById"]>>) {
  if (!request) {
    throw new Error("Care request is required.");
  }
  return {
    id: request.id,
    userId: request.userId,
    memberDisplayName: request.memberDisplayName,
    memberEmail: request.memberEmail,
    title: request.title,
    body: request.body,
    status: request.status,
    privacyLevel: request.privacyLevel,
    assigneeName: request.assigneeName,
    nextFollowUpAt: request.nextFollowUpAt,
    version: request.version,
    createdAt: request.createdAt,
    updatedAt: request.updatedAt
  };
}

type CareAdminActor = Pick<AdminUser, "id" | "name" | "role">;

type CareAdminDirectory = {
  listActiveUsersWithPermission(
    permission: "care:manage"
  ): Promise<AdminUser[]>;
  findActiveUserWithPermission(
    adminUserId: string,
    permission: "care:manage"
  ): Promise<AdminUser | null>;
};

const maxCareRequestListLimit = 500;

const pastoralCareRoles = new Set<AdminRole>(["owner", "admin", "pastor"]);
const adminRestrictedCareRoles = new Set<AdminRole>(["owner", "admin"]);

function assertAdminCanAccessCareRequest(
  actor: CareAdminActor,
  request: CareRequestAdmin
) {
  if (!canAccessCareRequest(actor, request)) {
    throw carePrivacyDenied(request.id);
  }
}

function canAccessCareRequest(
  actor: CareAdminActor,
  request: CareRequestAdmin
) {
  if (request.privacyLevel === "admin_restricted") {
    return canUseAdminRestrictedCare(actor);
  }
  if (request.privacyLevel === "assigned_team") {
    return (
      pastoralCareRoles.has(actor.role) ||
      request.assigneeAdminUserId === actor.id
    );
  }
  return pastoralCareRoles.has(actor.role);
}

function canViewAllCareRequests(actor: CareAdminActor) {
  return canUseAdminRestrictedCare(actor);
}

function canUseAdminRestrictedCare(actor: CareAdminActor) {
  return adminRestrictedCareRoles.has(actor.role);
}
