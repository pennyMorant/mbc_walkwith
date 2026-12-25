import type {
  SermonDiscussionGuide,
  SermonDiscussionGuideListQuery,
  SermonDiscussionGuideUpdateRequest,
  SermonDiscussionResponse,
  SermonDiscussionResponseListQuery
} from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";

import type {
  ClientRequest,
  ClientRequestResult
} from "../../shared/idempotency/client_request.js";
import { InMemoryClientRequests } from "../../shared/idempotency/in_memory_client_requests.js";
import {
  pageAfterListCursor,
  type ListPage
} from "../../shared/pagination/list_cursor.js";
import type {
  AuditLogBuilder,
  AuditLogWriter
} from "../audit/audit.repository.js";
import {
  rememberEntries,
  withDeferredAudit
} from "../audit/deferred_audit_writer.js";
import {
  SermonDiscussionPublicGuideConflictError,
  type SermonDiscussionGuideDraft,
  type SermonDiscussionGuideRepository
} from "./sermon-discussion-guide.repository.js";
import type { SermonDiscussionResponseCreateRecord } from "./sermon_discussion_response_client_request.js";

export class InMemorySermonDiscussionGuideRepository
  implements SermonDiscussionGuideRepository
{
  private guides = new Map<string, SermonDiscussionGuide>();
  // The unique index on sermon_discussion_guides.client_request_id.
  private guideRequests = new InMemoryClientRequests();
  private responses = new Map<string, SermonDiscussionResponse>();
  // Each response's submission, by who sent it.
  private responseRequests = new InMemoryClientRequests();

  constructor(private readonly audit: AuditLogWriter) {}

  async listGuides(
    query: SermonDiscussionGuideListQuery
  ): Promise<ListPage<SermonDiscussionGuide>> {
    const needle = query.query?.trim().toLowerCase();
    const guides = [...this.guides.values()].filter((guide) => {
      if (query.sermonId && guide.sermonId !== query.sermonId) {
        return false;
      }
      if (query.status && guide.status !== query.status) {
        return false;
      }
      if (query.audienceType && guide.audienceType !== query.audienceType) {
        return false;
      }
      return needle
        ? `${guide.title} ${guide.summary}`.toLowerCase().includes(needle)
        : true;
    });
    return pageAfterListCursor(
      guides,
      (guide) => ({ at: guide.updatedAt, id: guide.id }),
      query
    );
  }

  async getGuideById(id: string): Promise<SermonDiscussionGuide | null> {
    return this.guides.get(id) ?? null;
  }

  async getPublishedGuideBySermonId(
    sermonId: string
  ): Promise<SermonDiscussionGuide | null> {
    return (
      [...this.guides.values()].find(
        (guide) =>
          guide.sermonId === sermonId &&
          guide.status === "published" &&
          guide.audienceType === "public"
      ) ?? null
    );
  }

  async createGuide(
    draft: SermonDiscussionGuideDraft,
    clientRequest: ClientRequest,
    assertAllowed: () => void,
    audit: AuditLogBuilder<SermonDiscussionGuide>
  ): Promise<ClientRequestResult<SermonDiscussionGuide>> {
    const earlier = this.guideRequests.earlier(
      "",
      clientRequest.id,
      this.guides
    );
    if (earlier) {
      return earlier;
    }
    assertAllowed();
    const now = new Date().toISOString();
    const guide: SermonDiscussionGuide = {
      id: randomUUID(),
      ...draft,
      revision: 0,
      publishedAt: draft.status === "published" ? now : null,
      createdAt: now,
      updatedAt: now
    };
    this.guideRequests.remember("", clientRequest, guide.id);
    return {
      status: "created",
      value: await this.audited(this.guides, guide, audit)
    };
  }

  async updateGuide(
    id: string,
    input: SermonDiscussionGuideUpdateRequest,
    audit: AuditLogBuilder<SermonDiscussionGuide>
  ): Promise<SermonDiscussionGuide | null> {
    const existing = this.guides.get(id);
    if (!existing || existing.revision !== input.expectedRevision) {
      return null;
    }
    const now = new Date().toISOString();
    const nextStatus = input.status ?? existing.status;
    const nextAudienceType = input.audienceType ?? existing.audienceType;
    if (
      nextStatus === "published" &&
      nextAudienceType === "public" &&
      [...this.guides.values()].some(
        (guide) =>
          guide.id !== id &&
          guide.sermonId === existing.sermonId &&
          guide.status === "published" &&
          guide.audienceType === "public"
      )
    ) {
      throw new SermonDiscussionPublicGuideConflictError(existing.sermonId);
    }
    const updated: SermonDiscussionGuide = {
      ...existing,
      revision: existing.revision + 1,
      sourceLocale: input.sourceLocale ?? existing.sourceLocale,
      title: input.title === undefined ? existing.title : input.title.trim(),
      summary:
        input.summary === undefined
          ? existing.summary
          : input.summary.trim(),
      status: nextStatus,
      audienceType: nextAudienceType,
      audienceId:
        input.audienceId === undefined
          ? existing.audienceId
          : (input.audienceId ?? null),
      questions: input.questions ?? existing.questions,
      actionSteps: input.actionSteps ?? existing.actionSteps,
      prayerPrompts: input.prayerPrompts ?? existing.prayerPrompts,
      generatedMetadata:
        input.generatedMetadata ?? existing.generatedMetadata,
      publishedAt:
        nextStatus === "published" ? (existing.publishedAt ?? now) : null,
      updatedAt: now
    };
    return this.audited(this.guides, updated, audit);
  }

  async listResponses(
    query: SermonDiscussionResponseListQuery
  ): Promise<ListPage<SermonDiscussionResponse>> {
    const responses = [...this.responses.values()].filter((response) => {
      if (query.guideId && response.guideId !== query.guideId) {
        return false;
      }
      if (query.status && response.status !== query.status) {
        return false;
      }
      if (query.userType && response.userType !== query.userType) {
        return false;
      }
      return true;
    });
    return pageAfterListCursor(
      responses,
      (response) => ({ at: response.updatedAt, id: response.id }),
      query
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

  async hideResponse(
    id: string,
    audit: AuditLogBuilder<SermonDiscussionResponse>
  ): Promise<SermonDiscussionResponse | null> {
    const existing = this.responses.get(id);
    if (!existing || existing.status !== "shared_with_group") {
      return null;
    }
    return this.audited(
      this.responses,
      {
        ...existing,
        status: "hidden",
        updatedAt: new Date().toISOString()
      },
      audit
    );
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
