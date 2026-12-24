import type {
  AdminPrayerRequest,
  AdminPrayerRequestListQuery,
  AdminPrayerRequestUpdateRequest,
  MemberPrayerRequestListQuery,
  MemberSharedPrayerRequestListQuery,
  PrayerRequest,
  PrayerRequestListQuery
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
import type { InMemoryNotificationOutbox } from "../notifications/in_memory_notification_outbox.js";
import type { NotificationIntentBuilder } from "../notifications/notification_outbox.js";
import type {
  PrayerModerationChange,
  PrayerRepository,
  PrayerRequestCreateRecord
} from "./prayer.repository.js";

export class InMemoryPrayerRepository implements PrayerRepository {
  private requests = new Map<string, AdminPrayerRequest>(
    seedPrayerRequests.map((request) => [request.id, request])
  );
  // Each created request's submission, by its author ("" for guests).
  private clientRequests = new InMemoryClientRequests();

  constructor(
    private readonly audit: AuditLogWriter,
    private readonly notifications: InMemoryNotificationOutbox
  ) {}

  async listVisible(query: PrayerRequestListQuery): Promise<PrayerRequest[]> {
    return this.filterAndSort(query)
      .filter((request) => request.status === "approved")
      .filter((request) => request.visibility === "public")
      .map(publicPrayerFromAdmin);
  }

  async listByAuthor(
    authorUserId: string,
    query: MemberPrayerRequestListQuery
  ): Promise<PrayerRequest[]> {
    return [...this.requests.values()]
      .filter((request) => request.authorUserId === authorUserId)
      .filter((request) => {
        if (query.status && request.status !== query.status) {
          return false;
        }
        if (query.visibility && request.visibility !== query.visibility) {
          return false;
        }
        return true;
      })
      .sort(sortNewestFirst)
      .slice(0, query.limit)
      .map(publicPrayerFromAdmin);
  }

  async listSharedForMember(
    query: MemberSharedPrayerRequestListQuery
  ): Promise<PrayerRequest[]> {
    return [...this.requests.values()]
      .filter((request) => request.status === "approved")
      .filter((request) => isSharedWithMember(request, query))
      .sort(sortNewestFirst)
      .slice(0, query.limit)
      .map(publicPrayerFromAdmin);
  }

  async listAdmin(
    query: AdminPrayerRequestListQuery
  ): Promise<AdminPrayerRequest[]> {
    const normalizedQuery = query.query?.trim().toLowerCase();
    return [...this.requests.values()]
      .filter((request) => {
        if (query.status && request.status !== query.status) {
          return false;
        }
        if (query.visibility && request.visibility !== query.visibility) {
          return false;
        }
        if (query.groupId && request.groupId !== query.groupId) {
          return false;
        }
        if (normalizedQuery) {
          return [
            request.title,
            request.body,
            request.submitterName,
            request.submitterEmail ?? "",
            request.moderationNote
          ]
            .join(" ")
            .toLowerCase()
            .includes(normalizedQuery);
        }
        return true;
      })
      .sort(sortNewestFirst)
      .slice(0, query.limit);
  }

  async countAdminByStatus(
    status: AdminPrayerRequest["status"]
  ): Promise<number> {
    return [...this.requests.values()].filter(
      (request) => request.status === status
    ).length;
  }

  async getById(id: string): Promise<AdminPrayerRequest | null> {
    return this.requests.get(id) ?? null;
  }

  // Like the Postgres transactions: create, updateAdmin and delete write
  // their audit row only once the change succeeded, and a failed audit
  // undoes the change and the notification it queued.
  async create(
    input: PrayerRequestCreateRecord,
    audit: AuditLogBuilder<AdminPrayerRequest>
  ): Promise<ClientRequestResult<AdminPrayerRequest>> {
    // The Postgres unique (author, submission id), guests as one author: a
    // request an admin deleted frees its id.
    const scope = input.authorUserId ?? "";
    const earlier = this.clientRequests.earlier(
      scope,
      input.clientRequest.id,
      this.requests
    );
    if (earlier) {
      return earlier;
    }
    const now = new Date().toISOString();
    const request: AdminPrayerRequest = {
      id: randomUUID(),
      authorUserId: input.authorUserId,
      title: input.title,
      body: input.body,
      visibility: input.visibility,
      groupId: input.groupId,
      status: "pending",
      submitterName: input.submitterName,
      submitterEmail: input.submitterEmail,
      moderationNote: "",
      moderatedAt: null,
      moderatedByAdminUserId: null,
      createdAt: now,
      updatedAt: now
    };
    await this.audited(request.id, audit, async () => {
      this.requests.set(request.id, request);
      return request;
    });
    this.clientRequests.remember(scope, input.clientRequest, request.id);
    return { status: "created", value: request };
  }

  async updateAdmin(
    id: string,
    input: AdminPrayerRequestUpdateRequest & {
      moderatedByAdminUserId?: string | null;
    },
    audit: AuditLogBuilder<PrayerModerationChange>,
    notify?: NotificationIntentBuilder<PrayerModerationChange>
  ): Promise<AdminPrayerRequest | null> {
    const change = await this.audited(
      id,
      audit,
      async () => {
        const before = this.requests.get(id);
        return before ? { before, after: this.moderate(before, input) } : null;
      },
      notify
    );
    return change?.after ?? null;
  }

  async delete(
    id: string,
    audit: AuditLogBuilder<AdminPrayerRequest>
  ): Promise<boolean> {
    const deleted = await this.audited(id, audit, async () => {
      const existing = this.requests.get(id);
      this.requests.delete(id);
      return existing ?? null;
    });
    return deleted !== null;
  }

  private audited<T>(
    id: string,
    audit: AuditLogBuilder<T>,
    change: () => Promise<T | null>,
    notify?: NotificationIntentBuilder<T>
  ): Promise<T | null> {
    const outbox = this.notifications.begin();
    const rollback = rememberEntries(this.requests, (_, key) => key === id);
    return withDeferredAudit(
      this.audit,
      async (writer) => {
        const result = await change();
        const intent = result !== null ? notify?.(result) : null;
        if (intent) {
          await outbox.queue(intent);
        }
        if (result !== null) {
          await writer.record(audit(result));
        }
        return result;
      },
      () => {
        rollback();
        outbox.rollback();
      }
    );
  }

  private moderate(
    existing: AdminPrayerRequest,
    input: AdminPrayerRequestUpdateRequest & {
      moderatedByAdminUserId?: string | null;
    }
  ): AdminPrayerRequest {
    const visibility = input.visibility ?? existing.visibility;
    const now = new Date().toISOString();
    const updated: AdminPrayerRequest = {
      ...existing,
      visibility,
      groupId: visibility === "group" ? input.groupId ?? existing.groupId : null,
      status: input.status ?? existing.status,
      moderationNote: input.moderationNote ?? existing.moderationNote,
      moderatedAt:
        isModerationChange(input) ? now : existing.moderatedAt,
      moderatedByAdminUserId:
        isModerationChange(input)
          ? input.moderatedByAdminUserId ?? null
          : existing.moderatedByAdminUserId,
      updatedAt: now
    };
    this.requests.set(existing.id, updated);
    return updated;
  }

  private filterAndSort(query: PrayerRequestListQuery) {
    return [...this.requests.values()]
      .filter((request) => {
        if (query.visibility && request.visibility !== query.visibility) {
          return false;
        }
        if (query.groupId && request.groupId !== query.groupId) {
          return false;
        }
        return true;
      })
      .sort(sortNewestFirst)
      .slice(0, query.limit);
  }
}

function isModerationChange(input: AdminPrayerRequestUpdateRequest) {
  return (
    input.status !== undefined ||
    input.visibility !== undefined ||
    input.groupId !== undefined ||
    input.moderationNote !== undefined
  );
}

function publicPrayerFromAdmin(request: AdminPrayerRequest): PrayerRequest {
  return {
    id: request.id,
    title: request.title,
    body: request.body,
    visibility: request.visibility,
    groupId: request.groupId,
    status: request.status,
    submitterName: request.submitterName,
    createdAt: request.createdAt,
    updatedAt: request.updatedAt
  };
}

function sortNewestFirst(a: AdminPrayerRequest, b: AdminPrayerRequest) {
  return b.createdAt.localeCompare(a.createdAt);
}

function isSharedWithMember(
  request: AdminPrayerRequest,
  query: MemberSharedPrayerRequestListQuery
) {
  if (query.visibility === "private") {
    return false;
  }
  if (query.visibility === "group") {
    return Boolean(
      query.groupId &&
        request.visibility === "group" &&
        request.groupId === query.groupId
    );
  }
  if (query.visibility) {
    return request.visibility === query.visibility;
  }
  if (request.visibility === "public" || request.visibility === "members") {
    return true;
  }
  return Boolean(
    query.groupId &&
      request.visibility === "group" &&
      request.groupId === query.groupId
  );
}

const seedPrayerRequests: AdminPrayerRequest[] = [
  {
    id: "prayer-public-approved",
    authorUserId: null,
    title: "Sunday thanksgiving",
    body: "Give thanks for answered prayer this week.",
    visibility: "public",
    groupId: null,
    status: "approved",
    submitterName: "Prayer Team",
    submitterEmail: null,
    moderationNote: "Approved for public sharing.",
    moderatedAt: "2026-05-10T18:00:00.000Z",
    moderatedByAdminUserId: null,
    createdAt: "2026-05-10T18:00:00.000Z",
    updatedAt: "2026-05-10T18:00:00.000Z"
  },
  {
    id: "prayer-small-group-approved",
    authorUserId: null,
    title: "Small group care",
    body: "Please pray for a member recovering this week.",
    visibility: "group",
    groupId: "friday-fellowship",
    status: "approved",
    submitterName: "Care Team",
    submitterEmail: null,
    moderationNote: "Approved for group sharing.",
    moderatedAt: "2026-05-09T18:00:00.000Z",
    moderatedByAdminUserId: null,
    createdAt: "2026-05-09T18:00:00.000Z",
    updatedAt: "2026-05-09T18:00:00.000Z"
  },
  {
    id: "prayer-private-pending",
    authorUserId: null,
    title: "Private pastoral care",
    body: "A private request visible only to pastoral/admin staff.",
    visibility: "private",
    groupId: null,
    status: "pending",
    submitterName: "Member",
    submitterEmail: null,
    moderationNote: "",
    moderatedAt: null,
    moderatedByAdminUserId: null,
    createdAt: "2026-05-08T18:00:00.000Z",
    updatedAt: "2026-05-08T18:00:00.000Z"
  }
];
