import type {
  MemberCreateRequest,
  MemberListQuery,
  MemberSelfUpdateRequest,
  MemberUpdateRequest
} from "@mbc/api-contracts";

import type { AuditLogBuilder } from "../audit/audit.repository.js";
import { memberEmailConflict } from "./auth/member-auth-errors.js";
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

  getById(id: string) {
    return this.repository.getById(id);
  }

  /** An admin's create, audited in its transaction. */
  async createForAdmin(
    input: MemberCreateRequest,
    actorAdminUserId: string | null
  ) {
    const existing = await this.repository.getByEmail(input.email);
    if (existing) {
      throw memberEmailConflict(input.email);
    }
    try {
      return await this.repository.create(input, (member) =>
        memberCreateAudit(actorAdminUserId, member)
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
