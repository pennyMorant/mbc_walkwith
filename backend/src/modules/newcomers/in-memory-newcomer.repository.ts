import {
  openNewcomerStatuses,
  type NewcomerFollowUp,
  type NewcomerListQuery,
  type NewcomerProfile,
  type NewcomerUpdateRequest
} from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";

import type { ClientRequestResult } from "../../shared/idempotency/client_request.js";
import { InMemoryClientRequests } from "../../shared/idempotency/in_memory_client_requests.js";
import {
  pageAfterListCursor,
  type ListPage
} from "../../shared/pagination/list_cursor.js";
import { matchesSearch } from "../../shared/text/search_text.js";
import type {
  AuditLogBuilder,
  AuditLogInput,
  AuditLogWriter
} from "../audit/audit.repository.js";
import {
  rememberEntries,
  withDeferredAudit
} from "../audit/deferred_audit_writer.js";
import type {
  NewcomerContactChange,
  NewcomerCreateRecord,
  NewcomerFollowUpAttempt,
  NewcomerRepository,
  NewcomerUpdateAttempt
} from "./newcomer.repository.js";
import type { NewcomerFollowUpCreateRecord } from "./newcomer_client_request.js";

export class InMemoryNewcomerRepository implements NewcomerRepository {
  private newcomers = new Map<string, NewcomerProfile>();
  private followUps = new Map<string, NewcomerFollowUp>();
  // Each created profile's submission, and each follow-up's in its profile.
  private clientRequests = new InMemoryClientRequests();

  constructor(private readonly audit: AuditLogWriter) {}

  async list(query: NewcomerListQuery): Promise<ListPage<NewcomerProfile>> {
    return pageAfterListCursor(
      this.filtered(query),
      (newcomer) => ({ at: newcomer.updatedAt, id: newcomer.id }),
      query
    );
  }

  async countDue(before: Date): Promise<number> {
    return [...this.newcomers.values()].filter(
      ({ status, nextFollowUpAt }) =>
        openNewcomerStatuses.includes(status) &&
        nextFollowUpAt !== null &&
        new Date(nextFollowUpAt) < before
    ).length;
  }

  async getById(id: string): Promise<NewcomerProfile | null> {
    return this.newcomers.get(id) ?? null;
  }

  async create(
    input: NewcomerCreateRecord,
    audit: AuditLogBuilder<NewcomerProfile>
  ): Promise<ClientRequestResult<NewcomerProfile>> {
    // The Postgres unique submission id.
    const earlier = this.clientRequests.earlier(
      "",
      input.clientRequest.id,
      this.newcomers
    );
    if (earlier) {
      return earlier;
    }
    const now = new Date().toISOString();
    const newcomer: NewcomerProfile = {
      id: randomUUID(),
      externalUserId: input.externalUserId,
      linkedMemberUserId: null,
      displayName: input.displayName,
      email: input.email,
      phone: input.phone,
      preferredLanguage: input.preferredLanguage,
      source: input.source,
      interest: input.interest,
      status: "new",
      assigneeAdminUserId: null,
      assigneeName: "",
      nextFollowUpAt: null,
      createdAt: now,
      updatedAt: now
    };
    await this.auditedChange(newcomer.id, async (writer) => {
      this.newcomers.set(newcomer.id, newcomer);
      this.clientRequests.remember("", input.clientRequest, newcomer.id);
      await writer.record(audit(newcomer));
    });
    return { status: "created", value: newcomer };
  }

  async update(
    id: string,
    input: NewcomerUpdateRequest,
    audit: AuditLogBuilder<NewcomerUpdateAttempt>
  ): Promise<NewcomerProfile | null> {
    const existing = this.newcomers.get(id);
    if (!existing) {
      return null;
    }
    const updated: NewcomerProfile = {
      ...existing,
      linkedMemberUserId:
        input.linkedMemberUserId === undefined
          ? existing.linkedMemberUserId
          : input.linkedMemberUserId,
      preferredLanguage:
        input.preferredLanguage === undefined
          ? existing.preferredLanguage
          : input.preferredLanguage.trim(),
      interest:
        input.interest === undefined ? existing.interest : input.interest.trim(),
      status: input.status ?? existing.status,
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
      updatedAt: new Date().toISOString()
    };
    return this.auditedChange(id, async (writer) => {
      this.newcomers.set(id, updated);
      await writer.record(audit({ before: existing, after: updated }));
      return updated;
    });
  }

  async listFollowUps(newcomerId: string): Promise<NewcomerFollowUp[]> {
    return [...this.followUps.values()]
      .filter((followUp) => followUp.newcomerId === newcomerId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async createFollowUp(
    input: NewcomerFollowUpCreateRecord,
    change: (current: NewcomerProfile) => NewcomerContactChange | null,
    audit: (attempt: NewcomerFollowUpAttempt) => AuditLogInput[]
  ): Promise<ClientRequestResult<NewcomerFollowUp> | null> {
    const newcomer = this.newcomers.get(input.newcomerId);
    if (!newcomer) {
      return null;
    }
    const now = new Date().toISOString();
    const followUp: NewcomerFollowUp = {
      id: randomUUID(),
      newcomerId: input.newcomerId,
      authorAdminUserId: input.authorAdminUserId,
      authorName: input.authorName,
      note: input.note,
      createdAt: now
    };
    return this.clientRequests.createOnce(
      `follow_up:${newcomer.id}`,
      input.clientRequest,
      this.followUps,
      followUp.id,
      () =>
        this.auditedChange(newcomer.id, async (writer) => {
          this.followUps.set(followUp.id, followUp);
          const contactChange = change(newcomer);
          const after = contactChange
            ? { ...newcomer, ...contactChange, updatedAt: now }
            : newcomer;
          this.newcomers.set(newcomer.id, after);
          await writer.recordAll(audit({ followUp, before: newcomer, after }));
          return followUp;
        })
    );
  }

  // Like the Postgres transaction: the audit row is written only once the
  // change was made, and a failed audit undoes it.
  private auditedChange<T>(
    newcomerId: string,
    change: (writer: AuditLogWriter) => Promise<T>
  ): Promise<T> {
    const rollbacks = [
      rememberEntries(this.newcomers, (_, id) => id === newcomerId),
      rememberEntries(
        this.followUps,
        (followUp) => followUp.newcomerId === newcomerId
      )
    ];
    return withDeferredAudit(this.audit, change, () =>
      rollbacks.forEach((rollback) => rollback())
    );
  }

  private filtered(query: NewcomerListQuery) {
    return [...this.newcomers.values()]
      .filter((newcomer) => {
        if (query.status && newcomer.status !== query.status) {
          return false;
        }
        if (
          query.assigneeAdminUserId &&
          newcomer.assigneeAdminUserId !== query.assigneeAdminUserId
        ) {
          return false;
        }
        return matchesSearch(
          [
            newcomer.displayName,
            newcomer.email,
            newcomer.phone,
            newcomer.source,
            newcomer.interest,
            newcomer.assigneeName
          ],
          query.query
        );
      });
  }
}
