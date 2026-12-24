import type {
  MemberCreateRequest,
  MemberListItem,
  MemberListQuery,
  MemberNotificationSettings,
  MemberProfile,
  MemberUpdateRequest
} from "@mbc/api-contracts";

import type { AuditLogBuilder } from "../audit/audit.repository.js";

export class MemberEmailConflictRepositoryError extends Error {
  constructor(readonly email: string) {
    super("Member email already exists.");
    this.name = "MemberEmailConflictRepositoryError";
  }
}

export interface MemberRepository {
  list(query: MemberListQuery): Promise<MemberListItem[]>;
  listNotificationEligibleIds(
    preference: keyof MemberNotificationSettings,
    userIds?: string[]
  ): Promise<string[]>;
  getById(id: string): Promise<MemberProfile | null>;
  getByEmail(email: string): Promise<MemberProfile | null>;
  /**
   * Creates the member. An audited create passes audit; its row commits
   * with the member, and a failed audit write leaves no member.
   */
  create(
    input: MemberCreateRequest,
    audit?: AuditLogBuilder<MemberProfile>
  ): Promise<MemberProfile>;
  /**
   * Updates the member under its row lock. An audited update passes audit,
   * built from the member as the update found and left it; its row commits
   * with the update, and a failed audit write leaves the member unchanged.
   */
  update(
    id: string,
    input: MemberUpdateRequest,
    audit?: AuditLogBuilder<MemberUpdateAttempt>
  ): Promise<MemberProfile | null>;
}

export type MemberUpdateAttempt = {
  before: MemberProfile;
  after: MemberProfile;
};
