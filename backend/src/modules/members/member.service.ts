import type {
  MemberApproval,
  MemberApprovalRequest,
  MemberCreateRequest,
  MemberListQuery,
  MemberSelfUpdateRequest,
  MemberUpdateRequest
} from "@mbc/api-contracts";

import { settleClientRequest } from "../../shared/idempotency/client_request.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import { adminMemberCreateRequest } from "./admin_member_request.js";
import { memberEmailConflict } from "./auth/member-auth-errors.js";
import { memberCreateRequestConflict, memberNotPending } from "./member-errors.js";
import {
  memberCreateAudit,
  memberSelfUpdateAudit,
  memberUpdateAudit
} from "./member_audit.js";
import {
  MemberEmailConflictRepositoryError,
  type MemberRepository,
  type MemberUpdateAttempt
} from "./member.repository.js";

export class MemberService {
  constructor(private readonly repository: MemberRepository) {}

  list(query: MemberListQuery) {
    return this.repository.list(query);
  }

  /** Who signed up and waits for the church to let them in. */
  countPending() {
    return this.repository.countByStatus("pending");
  }

  /** Who waits, the newest first. */
  async listPending(): Promise<MemberApproval[]> {
    const page = await this.repository.list({ status: "pending", limit: 200 });
    return page.items.map(({ id, displayName, email, createdAt }) => ({
      id,
      displayName,
      email,
      createdAt
    }));
  }

  /**
   * Lets someone who signed up in, or not. Only while they wait: this never
   * brings back a member the church closed or blocked.
   */
  async review(
    id: string,
    decision: MemberApprovalRequest["decision"],
    actorAdminUserId: string | null
  ) {
    const member = await this.repository.update(
      id,
      { status: decision === "approve" ? "active" : "inactive" },
      (change) => memberUpdateAudit(actorAdminUserId, change),
      "pending"
    );
    if (!member) throw memberNotPending(id);
    return { status: member.status };
  }

  getById(id: string) {
    return this.repository.getById(id);
  }

  /**
   * An admin's create, audited in its transaction. Its clientRequestId makes
   * it idempotent: the same request again (a retry after a lost answer, a
   * second click) returns the member the first one created, as it is now,
   * without checking the email again, writing or auditing; so the retry
   * succeeds although that member now has the email. The same id with
   * another member is refused with idempotency_conflict.
   */
  async createForAdmin(
    input: MemberCreateRequest,
    actorAdminUserId: string | null
  ) {
    const { member, clientRequest } = adminMemberCreateRequest(input);
    try {
      const result = await this.repository.createForClientRequest(
        member,
        clientRequest,
        (created) => memberCreateAudit(actorAdminUserId, created)
      );
      return settleClientRequest(result, clientRequest, (earlier) =>
        memberCreateRequestConflict(earlier.id)
      );
    } catch (error) {
      if (error instanceof MemberEmailConflictRepositoryError) {
        throw memberEmailConflict(error.email);
      }
      throw error;
    }
  }

  /**
   * An admin's update, a status change included, audited in its
   * transaction. Null when there is no such member.
   */
  async updateForAdmin(
    id: string,
    input: MemberUpdateRequest,
    actorAdminUserId: string | null
  ) {
    // A missing member is not found even when the email is another's.
    if (!(await this.repository.getById(id))) {
      return null;
    }
    return this.updateWithEmailConflictCheck(id, input, (change) =>
      memberUpdateAudit(actorAdminUserId, change)
    );
  }

  /** An update the caller does not audit here. */
  update(id: string, input: MemberUpdateRequest) {
    return this.updateWithEmailConflictCheck(id, input);
  }

  private async updateWithEmailConflictCheck(
    id: string,
    input: MemberUpdateRequest,
    audit?: AuditLogBuilder<MemberUpdateAttempt>
  ) {
    if (input.email) {
      const existing = await this.repository.getByEmail(input.email);
      if (existing && existing.id !== id) {
        throw memberEmailConflict(input.email);
      }
    }
    try {
      return await this.repository.update(id, input, audit);
    } catch (error) {
      if (error instanceof MemberEmailConflictRepositoryError) {
        throw memberEmailConflict(error.email);
      }
      throw error;
    }
  }

  /** A member's update of their own profile, audited in its transaction. */
  updateSelf(id: string, input: MemberSelfUpdateRequest) {
    return this.repository.update(id, input, memberSelfUpdateAudit);
  }
}
