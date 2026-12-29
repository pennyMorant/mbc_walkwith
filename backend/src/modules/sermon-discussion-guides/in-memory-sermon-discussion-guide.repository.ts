import type {
  SermonDiscussionGuide,
  SermonDiscussionResponse
} from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";

import type { ClientRequestResult } from "../../shared/idempotency/client_request.js";
import { InMemoryClientRequests } from "../../shared/idempotency/in_memory_client_requests.js";
import type {
  AuditLogBuilder,
  AuditLogWriter
} from "../audit/audit.repository.js";
import {
  rememberEntries,
  withDeferredAudit
} from "../audit/deferred_audit_writer.js";
import type {
  SermonDiscussionContent,
  SermonDiscussionGuideRepository
} from "./sermon-discussion-guide.repository.js";
import type { SermonDiscussionResponseCreateRecord } from "./sermon_discussion_response_client_request.js";

export class InMemorySermonDiscussionGuideRepository
  implements SermonDiscussionGuideRepository
{
  private guides = new Map<string, SermonDiscussionGuide>();
  private responses = new Map<string, SermonDiscussionResponse>();
  // Each response's submission, by who sent it.
  private responseRequests = new InMemoryClientRequests();

  constructor(private readonly audit: AuditLogWriter) {}

  async getBySermonId(sermonId: string): Promise<SermonDiscussionGuide | null> {
    return (
      [...this.guides.values()].find((guide) => guide.sermonId === sermonId) ??
      null
    );
  }

  async getGuideById(id: string): Promise<SermonDiscussionGuide | null> {
    return this.guides.get(id) ?? null;
  }

  async save(
    sermonId: string,
    expectedRevision: number | null,
    content: SermonDiscussionContent,
    audit: AuditLogBuilder<SermonDiscussionGuide>
  ): Promise<SermonDiscussionGuide | null> {
    const existing = [...this.guides.values()].find(
      (guide) => guide.sermonId === sermonId
    );
    if ((existing?.revision ?? null) !== expectedRevision) {
      return null;
    }
    const now = new Date().toISOString();
    return this.audited(
      this.guides,
      {
        id: existing?.id ?? randomUUID(),
        sermonId,
        revision: existing ? existing.revision + 1 : 0,
        ...content,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now
      },
      audit
    );
  }

  async createResponse(
    record: SermonDiscussionResponseCreateRecord,
    validate: (guide: SermonDiscussionGuide) => void
  ): Promise<ClientRequestResult<SermonDiscussionResponse> | null> {
    const { clientRequest, viewer, ...details } = record;
    const scope = JSON.stringify([viewer.userType, viewer.userId]);
    const earlier = this.responseRequests.earlier(
      scope,
      clientRequest.id,
      this.responses
    );
    if (earlier) {
      return earlier;
    }
    const guide = this.guides.get(details.guideId);
    if (!guide) {
      return null;
    }
    validate(guide);
    const now = new Date().toISOString();
    const response: SermonDiscussionResponse = {
      id: randomUUID(),
      ...details,
      userType: viewer.userType,
      userId: viewer.userId,
      createdAt: now,
      updatedAt: now
    };
    this.responses.set(response.id, response);
    this.responseRequests.remember(scope, clientRequest, response.id);
    return { status: "created", value: response };
  }

  // Like the Postgres transaction: the audit row is written only once the
  // entry was saved, and a failed audit puts back what was there.
  private audited<T extends { id: string }>(
    entries: Map<string, T>,
    entry: T,
    audit: AuditLogBuilder<T>
  ): Promise<T> {
    return withDeferredAudit(
      this.audit,
      async (writer) => {
        entries.set(entry.id, entry);
        await writer.record(audit(entry));
        return entry;
      },
      rememberEntries(entries, (_, id) => id === entry.id)
    );
  }
}
