import type {
  MemberCreateRequest,
  MemberListItem,
  MemberListQuery,
  MemberNotificationSettings,
  MemberProfile,
  MemberUpdateRequest
} from "@mbc/api-contracts";

import type {
  ClientRequest,
  ClientRequestResult
} from "../../shared/idempotency/client_request.js";
import type { ListPage } from "../../shared/pagination/list_cursor.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";

export class MemberEmailConflictRepositoryError extends Error {
  constructor(readonly email: string) {
    super("Member email already exists.");
    this.name = "MemberEmailConflictRepositoryError";
  }
}

export interface MemberRepository {
  list(query: MemberListQuery): Promise<ListPage<MemberListItem>>;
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
    input: MemberCreateInput,
    audit?: AuditLogBuilder<MemberProfile>
  ): Promise<MemberProfile>;
  /**
   * Creates the member an admin's request asks for, unless a request with
   * the same client request id already created one: under a lock on the id,
   * before the email is checked, it looks for that member and returns it,
   * as it is now, with that request's hash, writing nothing. A created
   * member's audit row commits with it.
   */
  createForClientRequest(
    input: MemberCreateInput,
    clientRequest: ClientRequest,
    audit: AuditLogBuilder<MemberProfile>
  ): Promise<ClientRequestResult<MemberProfile>>;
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

/** A new member's fields, without the request id an admin's create sends. */
export type MemberCreateInput = Omit<MemberCreateRequest, "clientRequestId">;

export type MemberUpdateAttempt = {
  before: MemberProfile;
  after: MemberProfile;
};
