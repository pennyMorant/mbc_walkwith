import type {
  CareFollowUp,
  CareFollowUpCreateRequest,
  CareRequestAdmin,
  CareRequestCreateRequest,
  CareRequestListQuery,
  CareRequestStatus,
  CareRequestSummary,
  CareRequestUpdateRequest,
  MemberCareRequestListQuery
} from "@mbc/api-contracts";

import type {
  AuditLogBuilder,
  AuditLogInput
} from "../audit/audit.repository.js";

// Each change takes the builder of its audit rows and records them in the
// change's transaction: they commit with the change, and a failed audit
// write leaves no change.
export interface CareRepository {
  list(query: CareRequestListQuery): Promise<CareRequestAdmin[]>;
  listForUser(
    userId: string,
    query: MemberCareRequestListQuery
  ): Promise<CareRequestSummary[]>;
  getById(id: string): Promise<CareRequestAdmin | null>;
  create(
    input: CareRequestCreateInput,
    audit: AuditLogBuilder<CareRequestSummary>
  ): Promise<CareRequestSummary>;
  update(
    id: string,
    input: CareRequestUpdateInput,
    expectedVersion: number,
    audit: AuditLogBuilder<CareRequestUpdateAttempt>
  ): Promise<CareRequestAdmin | null>;
  listFollowUps(careRequestId: string): Promise<CareFollowUp[]>;
  createFollowUp(
    input: CareFollowUpCreateInput,
    expectedRequestVersion: number,
    transition: CareRequestStatusTransition | undefined,
    audit: CareFollowUpAuditBuilder
  ): Promise<CareFollowUp | null>;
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
 * found it and as it left it (advanced, or the same).
 */
export type CareFollowUpAttempt = {
  followUp: CareFollowUp;
  before: CareRequestRecord;
  after: CareRequestRecord;
};

export type CareFollowUpAuditBuilder = (
  attempt: CareFollowUpAttempt
) => readonly AuditLogInput[];

export type CareRequestCreateInput = CareRequestCreateRequest & {
  userId: string;
  memberDisplayName: string;
  memberEmail: string;
};

export type CareFollowUpCreateInput = CareFollowUpCreateRequest & {
  careRequestId: string;
  authorAdminUserId: string | null;
  authorName: string;
};

export type CareRequestUpdateInput = CareRequestUpdateRequest & {
  assigneeName?: string;
};

export type CareRequestStatusTransition = {
  expectedStatus: CareRequestStatus;
  nextStatus: CareRequestStatus;
};
