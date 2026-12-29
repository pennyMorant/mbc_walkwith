import type {
  CareFollowUp,
  CareFollowUpCreateRequest,
  CarePrivacyLevel,
  CareRequestAdmin,
  CareRequestCreateRequest,
  CareRequestListQuery,
  CareRequestStatus,
  CareRequestSummary,
  CareRequestUpdateRequest,
  MemberCareRequestListQuery
} from "@mbc/api-contracts";

import type {
  ClientRequest,
  ClientRequestResult
} from "../../shared/idempotency/client_request.js";
import type { ListPage } from "../../shared/pagination/list_cursor.js";
import type {
  AuditLogBuilder,
  AuditLogInput
} from "../audit/audit.repository.js";
import type { CareRequestScope } from "./care_access_rules.js";

// Each change takes the builder of its audit rows and records them in the
// change's transaction: they commit with the change, and a failed audit
// write leaves no change.
export interface CareRepository {
  /** Only requests in [scope]. */
  list(
    query: CareRequestListQuery,
    scope: CareRequestScope
  ): Promise<ListPage<CareRequestAdmin>>;
  listForUser(
    userId: string,
    query: MemberCareRequestListQuery
  ): Promise<ListPage<CareRequestSummary>>;
  /**
   * Requests not ended whose next contact is before the moment, of those
   * privacy levels.
   */
  countDue(
    before: Date,
    privacyLevels: readonly CarePrivacyLevel[]
  ): Promise<number>;
  getById(id: string): Promise<CareRequestAdmin | null>;
  // First looks, under a lock on the submission id, for the request the
  // member's earlier submission with that id made, and returns it as it is
  // now with that submission's hash, writing and auditing nothing: two at
  // once make one request.
  create(
    input: CareRequestCreateInput,
    audit: AuditLogBuilder<CareRequestSummary>
  ): Promise<ClientRequestResult<CareRequestSummary>>;
  update(
    id: string,
    input: CareRequestUpdateInput,
    expectedVersion: number,
    audit: AuditLogBuilder<CareRequestUpdateAttempt>
  ): Promise<CareRequestAdmin | null>;
  listFollowUps(careRequestId: string): Promise<CareFollowUp[]>;
  /**
   * Adds the follow-up under the care request's row lock. First, before the
   * version is checked, it looks for the follow-up an admin request with
   * the same client request id added to this care request, and returns it
   * with that request's hash, writing nothing. change is what the contact
   * changes about the care request. Null when the care request
   * is gone or no longer at expectedRequestVersion.
   */
  createFollowUp(
    input: CareFollowUpCreateInput,
    expectedRequestVersion: number,
    change: CareContactChange | null,
    audit: CareFollowUpAuditBuilder
  ): Promise<ClientRequestResult<CareFollowUp> | null>;
}

/** A care request without its follow-ups, as an audit snapshot reads it. */
export type CareRequestRecord = Omit<CareRequestAdmin, "followUps">;

/** The request as the update's transaction found it and as it left it. */
export type CareRequestUpdateAttempt = {
  before: CareRequestRecord;
  after: CareRequestRecord;
};

/**
 * The follow-up a transaction created, with its request as the transaction
 * found it and as it left it (changed, or the same).
 */
export type CareFollowUpAttempt = {
  followUp: CareFollowUp;
  before: CareRequestRecord;
  after: CareRequestRecord;
};

export type CareFollowUpAuditBuilder = (
  attempt: CareFollowUpAttempt
) => readonly AuditLogInput[];

export type CareRequestCreateInput = Omit<
  CareRequestCreateRequest,
  "clientRequestId"
> & {
  userId: string;
  memberDisplayName: string;
  memberEmail: string;
  clientRequest: ClientRequest;
};

export type CareFollowUpCreateInput = Omit<
  CareFollowUpCreateRequest,
  "clientRequestId"
> & {
  careRequestId: string;
  authorAdminUserId: string | null;
  authorName: string;
  /** The admin form submission that adds it. */
  clientRequest: ClientRequest;
};

export type CareRequestUpdateInput = CareRequestUpdateRequest & {
  assigneeName?: string;
};

/** What a follow-up changes about its care request. */
export type CareContactChange = {
  status?: CareRequestStatus;
  nextFollowUpAt?: null;
};
