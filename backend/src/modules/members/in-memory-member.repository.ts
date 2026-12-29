import type {
  MemberListItem,
  MemberListQuery,
  MemberNotificationSettings,
  MemberProfile,
  MemberStatus
} from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";

import type {
  ClientRequest,
  ClientRequestResult
} from "../../shared/idempotency/client_request.js";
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
  MemberEmailConflictRepositoryError,
  type MemberCreateInput,
  type MemberUpdateInput,
  type MemberRepository,
  type MemberUpdateAttempt
} from "./member.repository.js";
import { nextMemberUpdatedAt } from "./member_updated_at.js";
import { seedMemberIds } from "./in_memory_member_seed_ids.js";

export class InMemoryMemberRepository implements MemberRepository {
  private members = new Map<string, MemberProfile>(
    seedMembers.map((member) => [member.id, member])
  );
  private clientRequests = new InMemoryClientRequests();

  constructor(private readonly audit: AuditLogWriter) {}

  async list(query: MemberListQuery): Promise<ListPage<MemberListItem>> {
    const members = [...this.members.values()].filter((member) => {
      if (query.status && member.status !== query.status) {
        return false;
      }
      if (
        query.fellowshipGroupId &&
        member.fellowshipGroupId !== query.fellowshipGroupId
      ) {
        return false;
      }
      return matchesSearch(
        [member.email, member.displayName, member.phone],
        query.query
      );
    });
    return mapListPage(
      pageAfterListCursor(members, updatedKey, query),
      memberListItemFromProfile
    );
  }

  async getById(id: string): Promise<MemberProfile | null> {
    return this.members.get(id) ?? null;
  }

  async countByStatus(status: MemberStatus) {
    return [...this.members.values()].filter(
      (member) => member.status === status
    ).length;
  }

  async listNotificationEligibleIds(
    preference: keyof MemberNotificationSettings,
    userIds?: string[]
  ): Promise<string[]> {
    const allowedUserIds = userIds ? new Set(userIds) : null;
    return [...this.members.values()]
      .filter(
        (member) =>
          member.status === "active" &&
          member.notificationSettings[preference] &&
          (!allowedUserIds || allowedUserIds.has(member.id))
      )
      .map((member) => member.id);
  }

  async getByEmail(email: string): Promise<MemberProfile | null> {
    const normalizedEmail = email.trim().toLowerCase();
    return (
      [...this.members.values()].find(
        (member) => member.email.toLowerCase() === normalizedEmail
      ) ?? null
    );
  }

  async create(
    input: MemberCreateInput,
    audit?: AuditLogBuilder<MemberProfile>
  ): Promise<MemberProfile> {
    const id = randomUUID();
    return this.auditedChange(id, async (writer) => {
      const member = this.insert(id, input);
      if (audit) {
        await writer.record(audit(member));
      }
      return member;
    });
  }

  async createForClientRequest(
    input: MemberCreateInput,
    clientRequest: ClientRequest,
    audit: AuditLogBuilder<MemberProfile>
  ): Promise<ClientRequestResult<MemberProfile>> {
    const id = randomUUID();
    return this.auditedChange(id, async (writer) => {
      const earlier = this.clientRequests.earlier(
        "",
        clientRequest.id,
        this.members
      );
      if (earlier) {
        return earlier;
      }
      const member = this.insert(id, input);
      this.clientRequests.remember("", clientRequest, member.id);
      await writer.record(audit(member));
      return { status: "created", value: member };
    });
  }

  async update(
    id: string,
    input: MemberUpdateInput,
    audit?: AuditLogBuilder<MemberUpdateAttempt>,
    whileStatus?: MemberStatus
  ): Promise<MemberProfile | null> {
    return this.auditedChange(id, async (writer) => {
      const before = this.members.get(id);
      if (whileStatus && before?.status !== whileStatus) return null;
      const after = this.replace(id, input);
      if (before && after && audit) {
        await writer.record(audit({ before, after }));
      }
      return after;
    });
  }

  // Like the Postgres transaction: the change's audit row is written only
  // once it succeeded, and a failed audit write undoes the change.
  remove(id: string) {
    this.members.delete(id);
  }

  private auditedChange<T>(
    id: string,
    change: (writer: AuditLogWriter) => Promise<T>
  ): Promise<T> {
    const rollbacks = [
      rememberEntries(this.members, (_, key) => key === id),
      this.clientRequests.snapshot()
    ];
    return withDeferredAudit(this.audit, change, () =>
      rollbacks.forEach((rollback) => rollback())
    );
  }

  private insert(id: string, input: MemberCreateInput): MemberProfile {
    const normalizedEmail = input.email.trim().toLowerCase();
    if (
      [...this.members.values()].some(
        (member) => member.email.toLowerCase() === normalizedEmail
      )
    ) {
      throw new MemberEmailConflictRepositoryError(input.email);
    }
    const now = new Date().toISOString();
    const member: MemberProfile = {
      id,
      email: normalizedEmail,
      displayName: input.displayName,
      phone: input.phone ?? null,
      address: input.address ?? null,
      faithStartYear: input.faithStartYear ?? null,
      baptizedYear: input.baptizedYear ?? null,
      joinedChurchAt: input.joinedChurchAt ?? null,
      emergencyContactName: input.emergencyContactName ?? null,
      emergencyContactPhone: input.emergencyContactPhone ?? null,
      status: input.status ?? "active",
      roles: input.roles ?? ["member"],
      appLocale: input.appLocale ?? "en",
      fellowshipGroupId: input.fellowshipGroupId ?? null,
      notificationSettings: normalizeNotifications(input.notificationSettings),
      createdAt: now,
      updatedAt: now
    };
    this.members.set(member.id, member);
    return member;
  }

  private replace(id: string, input: MemberUpdateInput): MemberProfile | null {
    const existing = this.members.get(id);
    if (!existing) {
      return null;
    }
    if (input.email) {
      const normalizedEmail = input.email.trim().toLowerCase();
      const conflict = [...this.members.values()].some(
        (member) =>
          member.id !== id && member.email.toLowerCase() === normalizedEmail
      );
      if (conflict) {
        throw new MemberEmailConflictRepositoryError(input.email);
      }
    }

    const updated: MemberProfile = {
      ...existing,
      email: input.email ? input.email.trim().toLowerCase() : existing.email,
      displayName: input.displayName ?? existing.displayName,
      phone: input.phone === undefined ? existing.phone : input.phone,
      address: input.address === undefined ? existing.address : input.address,
      faithStartYear:
        input.faithStartYear === undefined
          ? existing.faithStartYear
          : input.faithStartYear,
      baptizedYear:
        input.baptizedYear === undefined
          ? existing.baptizedYear
          : input.baptizedYear,
      joinedChurchAt:
        input.joinedChurchAt === undefined
          ? existing.joinedChurchAt
          : input.joinedChurchAt,
      emergencyContactName:
        input.emergencyContactName === undefined
          ? existing.emergencyContactName
          : input.emergencyContactName,
      emergencyContactPhone:
        input.emergencyContactPhone === undefined
          ? existing.emergencyContactPhone
          : input.emergencyContactPhone,
      status: input.status ?? existing.status,
      roles: input.roles ?? existing.roles,
      appLocale: input.appLocale ?? existing.appLocale,
      fellowshipGroupId:
        input.fellowshipGroupId === undefined
          ? existing.fellowshipGroupId
          : input.fellowshipGroupId,
      notificationSettings: input.notificationSettings
        ? normalizeNotifications(input.notificationSettings)
        : existing.notificationSettings,
      updatedAt: nextMemberUpdatedAt(new Date(existing.updatedAt)).toISOString()
    };
    this.members.set(id, updated);
    return updated;
  }
}

function memberListItemFromProfile(member: MemberProfile): MemberListItem {
  return {
    id: member.id,
    email: member.email,
    displayName: member.displayName,
    status: member.status,
    roles: member.roles,
    appLocale: member.appLocale,
    fellowshipGroupId: member.fellowshipGroupId,
    createdAt: member.createdAt,
    updatedAt: member.updatedAt
  };
}

function normalizeNotifications(
  settings: Partial<MemberNotificationSettings> | undefined
): MemberNotificationSettings {
  return {
    weeklyBulletin: settings?.weeklyBulletin ?? true,
    sermonPublished: settings?.sermonPublished ?? true,
    lifePostPublished: settings?.lifePostPublished ?? true,
    prayerUpdates: settings?.prayerUpdates ?? false
  };
}

const seedMembers: MemberProfile[] = [
  {
    id: seedMemberIds.lee,
    email: "grace@example.com",
    displayName: "Grace Lee",
    phone: null,
    address: null,
    faithStartYear: null,
    baptizedYear: null,
    joinedChurchAt: null,
    emergencyContactName: null,
    emergencyContactPhone: null,
    status: "active",
    roles: ["member"],
    appLocale: "en",
    fellowshipGroupId: "friday-fellowship",
    notificationSettings: normalizeNotifications({ prayerUpdates: true }),
    createdAt: "2026-05-01T18:00:00.000Z",
    updatedAt: "2026-05-01T18:00:00.000Z"
  },
  {
    id: seedMemberIds.chan,
    email: "daniel@example.com",
    displayName: "Daniel Chan",
    phone: "+1 555 0100",
    address: null,
    faithStartYear: 2012,
    baptizedYear: 2014,
    joinedChurchAt: "2020-01-05",
    emergencyContactName: null,
    emergencyContactPhone: null,
    status: "active",
    roles: ["leader"],
    appLocale: "zh-Hans",
    fellowshipGroupId: "friday-fellowship",
    notificationSettings: normalizeNotifications(undefined),
    createdAt: "2026-05-02T18:00:00.000Z",
    updatedAt: "2026-05-02T18:00:00.000Z"
  }
];

function updatedKey(row: { id: string; updatedAt: string }) {
  return { at: row.updatedAt, id: row.id };
}
