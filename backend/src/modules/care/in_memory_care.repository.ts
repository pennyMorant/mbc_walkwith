import type {
  CareFollowUp,
  CarePrivacyLevel,
  CareRequestAdmin,
  CareRequestListQuery,
  CareRequestSummary,
  MemberCareRequestListQuery
} from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";

import type { ClientRequestResult } from "../../shared/idempotency/client_request.js";
import { InMemoryClientRequests } from "../../shared/idempotency/in_memory_client_requests.js";
import {
  mapListPage,
  pageAfterListCursor,
  type ListPage
} from "../../shared/pagination/list_cursor.js";
import { matchesSearch } from "../../shared/text/search_text.js";
import type {
  AuditLogBuilder,
  AuditLogWriter
} from "../audit/audit.repository.js";
import {
  rememberEntries,
  withDeferredAudit
} from "../audit/deferred_audit_writer.js";
import {
  isInCareRequestScope,
  type CareRequestScope
} from "./care_access_rules.js";
import type {
  CareContactChange,
  CareFollowUpAuditBuilder,
  CareFollowUpCreateInput,
  CareRepository,
  CareRequestCreateInput,
  CareRequestUpdateAttempt,
  CareRequestUpdateInput
} from "./care.repository.js";

export class InMemoryCareRepository implements CareRepository {
  private requests = new Map<string, CareRequestAdmin>();
  private followUps = new Map<string, CareFollowUp>();
  private followUpClientRequests = new InMemoryClientRequests();
  // Each created request's submission, by its member.
  private requestClientRequests = new InMemoryClientRequests();

  constructor(private readonly audit: AuditLogWriter) {}

  async list(
    query: CareRequestListQuery,
    scope: CareRequestScope
  ): Promise<ListPage<CareRequestAdmin>> {
    const requests = this.filtered(query).filter((request) =>
      isInCareRequestScope(scope, request)
    );
    return mapListPage(
      pageAfterListCursor(requests, updatedKey, query),
      toAdminListItem
    );
  }

  async listForUser(
    userId: string,
    query: MemberCareRequestListQuery
  ): Promise<ListPage<CareRequestSummary>> {
    const requests = this.filtered({ ...query, userId });
    return mapListPage(
      pageAfterListCursor(requests, updatedKey, query),
      toSummary
    );
  }

  async countDue(
    before: Date,
    privacyLevels: readonly CarePrivacyLevel[]
  ): Promise<number> {
    return [...this.requests.values()].filter(
      ({ status, privacyLevel, nextFollowUpAt }) =>
        status !== "resolved" &&
        privacyLevels.includes(privacyLevel) &&
        nextFollowUpAt !== null &&
        new Date(nextFollowUpAt) < before
    ).length;
  }

  async getById(id: string): Promise<CareRequestAdmin | null> {
    const request = this.requests.get(id);
    return request ? this.withFollowUps(request) : null;
  }

  async create(
    input: CareRequestCreateInput,
    audit: AuditLogBuilder<CareRequestSummary>
  ): Promise<ClientRequestResult<CareRequestSummary>> {
    // The Postgres unique (member, submission id).
    const earlier = this.requestClientRequests.earlier(
      input.userId,
      input.clientRequest.id,
      this.requests
    );
    if (earlier) {
      return { ...earlier, value: toSummary(earlier.value) };
    }
    const id = randomUUID();
    const request = await this.auditedChange(id, async (writer) => {
      const request = this.insert(id, input);
      this.requestClientRequests.remember(
        input.userId,
        input.clientRequest,
        id
      );
      await writer.record(audit(request));
      return request;
    });
    return { status: "created", value: request };
  }


  async update(
    id: string,
    input: CareRequestUpdateInput,
    expectedVersion: number,
    audit: AuditLogBuilder<CareRequestUpdateAttempt>
  ): Promise<CareRequestAdmin | null> {
    return this.auditedChange(id, async (writer) => {
      const before = this.requests.get(id);
      const after = this.replace(id, input, expectedVersion);
      if (!before || !after) {
        return null;
      }
      await writer.record(audit({ before, after }));
      return this.withFollowUps(after);
    });
  }

  async createFollowUp(
    input: CareFollowUpCreateInput,
    expectedRequestVersion: number,
    change: CareContactChange | null,
    audit: CareFollowUpAuditBuilder
  ): Promise<ClientRequestResult<CareFollowUp> | null> {
    return this.auditedChange(input.careRequestId, async (writer) => {
      const before = this.requests.get(input.careRequestId);
      const earlier = this.followUpClientRequests.earlier(
        input.careRequestId,
        input.clientRequest.id,
        this.followUps
      );
      if (before && earlier) {
        return earlier;
      }
      const followUp = this.insertFollowUp(
        input,
        expectedRequestVersion,
        change
      );
      const after = this.requests.get(input.careRequestId);
      if (!before || !after || !followUp) {
        return null;
      }
      this.followUpClientRequests.remember(
        input.careRequestId,
        input.clientRequest,
        followUp.id
      );
      await writer.recordAll(audit({ followUp, before, after }));
      return { status: "created", value: followUp };
    });
  }

  // Like the Postgres transaction: the change's audit rows are written only
  // once it succeeded, and a failed audit write undoes the change.
  private auditedChange<T>(
    careRequestId: string,
    change: (writer: AuditLogWriter) => Promise<T>
  ): Promise<T> {
    const rollbacks = [
      rememberEntries(this.requests, (_, id) => id === careRequestId),
      rememberEntries(
        this.followUps,
        (followUp) => followUp.careRequestId === careRequestId
      ),
      this.followUpClientRequests.snapshot()
    ];
    return withDeferredAudit(this.audit, change, () =>
      rollbacks.forEach((rollback) => rollback())
    );
  }

  private insert(id: string, input: CareRequestCreateInput) {
    const now = new Date().toISOString();
    const request: CareRequestAdmin = {
      id,
      userId: input.userId,
      memberDisplayName: input.memberDisplayName,
      memberEmail: input.memberEmail,
      title: input.title.trim(),
      body: input.body.trim(),
      status: "submitted",
      privacyLevel: input.privacyLevel,
      assigneeAdminUserId: null,
      assigneeName: "",
      nextFollowUpAt: null,
      internalNote: "",
      version: 1,
      followUps: [],
      createdAt: now,
      updatedAt: now
    };
    this.requests.set(request.id, request);
    return toSummary(request);
  }

  private replace(
    id: string,
    input: CareRequestUpdateInput,
    expectedVersion: number
  ): CareRequestAdmin | null {
    const existing = this.requests.get(id);
    if (!existing || existing.version !== expectedVersion) {
      return null;
    }
    const updated: CareRequestAdmin = {
      ...existing,
      status: input.status ?? existing.status,
      privacyLevel: input.privacyLevel ?? existing.privacyLevel,
      assigneeAdminUserId:
        input.assigneeAdminUserId === undefined
          ? existing.assigneeAdminUserId
          : input.assigneeAdminUserId,
      assigneeName:
        input.assigneeName === undefined
          ? existing.assigneeName
          : input.assigneeName.trim(),
      nextFollowUpAt:
        input.nextFollowUpAt === undefined
          ? existing.nextFollowUpAt
          : input.nextFollowUpAt,
      internalNote:
        input.internalNote === undefined
          ? existing.internalNote
          : input.internalNote.trim(),
      version: existing.version + 1,
      updatedAt: new Date().toISOString()
    };
    this.requests.set(id, updated);
    return updated;
  }

  async listFollowUps(careRequestId: string): Promise<CareFollowUp[]> {
    return [...this.followUps.values()]
      .filter((followUp) => followUp.careRequestId === careRequestId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  private insertFollowUp(
    input: CareFollowUpCreateInput,
    expectedRequestVersion: number,
    change: CareContactChange | null
  ): CareFollowUp | null {
    const request = this.requests.get(input.careRequestId);
    if (!request || request.version !== expectedRequestVersion) {
      return null;
    }
    const now = new Date().toISOString();
    const followUp: CareFollowUp = {
      id: randomUUID(),
      careRequestId: input.careRequestId,
      authorAdminUserId: input.authorAdminUserId,
      authorName: input.authorName,
      note: input.note.trim(),
      createdAt: now
    };
    this.followUps.set(followUp.id, followUp);
    if (change) {
      this.requests.set(input.careRequestId, {
        ...request,
        ...change,
        version: request.version + 1,
        updatedAt: now
      });
    }
    return followUp;
  }

  private filtered(query: CareRequestListQuery) {
    return [...this.requests.values()]
      .filter((request) => {
        if (query.status && request.status !== query.status) {
          return false;
        }
        if (query.userId && request.userId !== query.userId) {
          return false;
        }
        return matchesSearch(
          [
            request.title,
            request.memberDisplayName,
            request.memberEmail,
            request.assigneeName
          ],
          query.query
        );
      });
  }

  private withFollowUps(request: CareRequestAdmin): CareRequestAdmin {
    return {
      ...request,
      followUps: [...this.followUps.values()]
        .filter((followUp) => followUp.careRequestId === request.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    };
  }
}

function toAdminListItem(request: CareRequestAdmin): CareRequestAdmin {
  return { ...request, followUps: [] };
}

function toSummary(request: CareRequestAdmin): CareRequestSummary {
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

function updatedKey(row: { id: string; updatedAt: string }) {
  return { at: row.updatedAt, id: row.id };
}
