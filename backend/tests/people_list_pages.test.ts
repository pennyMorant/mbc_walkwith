import { randomUUID } from "node:crypto";
import type {
  AdminRole,
  CarePrivacyLevel,
  PrayerRequestCreateRequest
} from "@mbc/api-contracts";
import { memberCreateRequestSchema } from "@mbc/api-contracts";
import { afterAll, describe, expect, it } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import type { CareRepository } from "../src/modules/care/care.repository.js";
import { careRequestScope } from "../src/modules/care/care_access_rules.js";
import { InMemoryCareRepository } from "../src/modules/care/in_memory_care.repository.js";
import { PostgresCareRepository } from "../src/modules/care/postgres_care.repository.js";
import { InMemoryMemberRepository } from "../src/modules/members/in-memory-member.repository.js";
import type { MemberRepository } from "../src/modules/members/member.repository.js";
import { PostgresMemberRepository } from "../src/modules/members/postgres-member.repository.js";
import { InMemoryNewcomerRepository } from "../src/modules/newcomers/in-memory-newcomer.repository.js";
import type { NewcomerRepository } from "../src/modules/newcomers/newcomer.repository.js";
import { PostgresNewcomerRepository } from "../src/modules/newcomers/postgres-newcomer.repository.js";
import { InMemoryPrayerRepository } from "../src/modules/prayer/in-memory-prayer.repository.js";
import { PostgresPrayerRepository } from "../src/modules/prayer/postgres-prayer.repository.js";
import type { PrayerRepository } from "../src/modules/prayer/prayer.repository.js";
import { createManagedDb } from "../src/shared/db/client.js";
import { adminUsers } from "../src/shared/db/schema/admin.js";
import { clientRequest } from "../src/shared/idempotency/client_request.js";
import {
  at,
  auditedByTest,
  itPagesOnceThrough,
  marker,
  rolledBack,
  rowTimes,
  writeRows,
  type PagedList
} from "./list_pages_test_support.js";
import { testNotificationOutbox } from "./notification_outbox_test_support.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;

type Repositories = {
  members: MemberRepository;
  newcomers: NewcomerRepository;
  care: CareRepository;
  prayer: PrayerRepository;
  /** An admin care requests can be assigned to. */
  adminId: string;
};

const owner = { id: randomUUID(), name: "Synthetic Owner", role: "owner" } as const;

async function saveMember(members: MemberRepository, displayName: string) {
  const { clientRequestId: _, ...input } = memberCreateRequestSchema.parse({
    clientRequestId: randomUUID(),
    email: `${randomUUID()}@example.com`,
    displayName
  });
  return (await members.create(input)).id;
}

async function saveNewcomer(newcomers: NewcomerRepository, displayName: string) {
  const { value } = await newcomers.create(
    {
      externalUserId: null,
      displayName,
      email: null,
      phone: null,
      preferredLanguage: "en",
      source: "app",
      interest: "",
      clientRequest: clientRequest(randomUUID(), { displayName })
    },
    auditedByTest
  );
  return value.id;
}

async function saveCareRequest(
  care: CareRepository,
  userId: string,
  title: string,
  privacyLevel: CarePrivacyLevel = "pastoral_only",
  assigneeAdminUserId?: string
) {
  const { value } = await care.create(
    {
      userId,
      memberDisplayName: "Synthetic Care Member",
      memberEmail: "synthetic-care-member@example.com",
      title,
      body: "Synthetic care body.",
      privacyLevel,
      clientRequest: clientRequest(randomUUID(), { title })
    },
    auditedByTest
  );
  if (assigneeAdminUserId) {
    const created = (await care.getById(value.id))!;
    await care.update(
      value.id,
      {
        assigneeAdminUserId,
        assigneeName: "Synthetic Assignee"
      },
      created.version,
      auditedByTest
    );
  }
  return value.id;
}

async function savePrayer(
  prayer: PrayerRepository,
  input: {
    title: string;
    visibility: PrayerRequestCreateRequest["visibility"];
    groupId?: string;
    authorUserId?: string;
    approved?: boolean;
  }
) {
  const { value } = await prayer.create(
    {
      authorUserId: input.authorUserId ?? null,
      title: input.title,
      body: "Synthetic prayer body.",
      visibility: input.visibility,
      groupId: input.groupId ?? null,
      submitterName: "Synthetic Guest",
      submitterEmail: null,
      clientRequest: clientRequest(randomUUID(), { title: input.title })
    },
    auditedByTest
  );
  if (input.approved ?? true) {
    await prayer.updateAdmin(value.id, { status: "approved" }, auditedByTest);
  }
  return value.id;
}

const lists: PagedList<Repositories>[] = [
  {
    name: "members",
    async seed({ members }) {
      const query = marker();
      const rows = await writeRows(() => saveMember(members, query));
      await saveMember(members, marker());
      return { rows, read: (page) => members.list({ ...page, query }) };
    }
  },
  {
    name: "newcomers",
    async seed({ newcomers }) {
      const query = marker();
      const rows = await writeRows(() => saveNewcomer(newcomers, query));
      await saveNewcomer(newcomers, marker());
      return { rows, read: (page) => newcomers.list({ ...page, query }) };
    }
  },
  {
    name: "care requests",
    async seed({ care }) {
      const query = marker();
      const rows = await writeRows(() =>
        saveCareRequest(care, randomUUID(), query)
      );
      await saveCareRequest(care, randomUUID(), marker());
      return {
        rows,
        read: (page) => care.list({ ...page, query }, careRequestScope(owner))
      };
    }
  },
  {
    name: "a member's care requests",
    async seed({ care }) {
      const userId = randomUUID();
      const rows = await writeRows(() =>
        saveCareRequest(care, userId, marker())
      );
      await saveCareRequest(care, randomUUID(), marker());
      return { rows, read: (page) => care.listForUser(userId, page) };
    }
  },
  {
    name: "prayer requests for admins",
    async seed({ prayer }) {
      const query = marker();
      const save = (approved: boolean) =>
        savePrayer(prayer, { title: query, visibility: "private", approved });
      const rows = await writeRows(() => save(false));
      await save(true);
      return {
        rows,
        read: (page) => prayer.listAdmin({ ...page, query, status: "pending" })
      };
    }
  },
  {
    name: "public prayer requests",
    async seed({ prayer }) {
      // Nothing narrows this list to the test's own rows, so the ones it
      // already shows go first.
      const { items } = await prayer.listVisible({ limit: 100 });
      for (const { id } of items) {
        await prayer.delete(id, auditedByTest);
      }
      const save = (visibility: "public" | "members", approved: boolean) =>
        savePrayer(prayer, { title: "Synthetic", visibility, approved });
      const rows = await writeRows(() => save("public", true));
      await at(rowTimes[1], () => save("public", false));
      await at(rowTimes[1], () => save("members", true));
      // Another visibility does not turn into the public ones.
      expect(
        (await prayer.listVisible({ limit: 100, visibility: "members" })).items
      ).toEqual([]);
      return { rows, read: (page) => prayer.listVisible(page) };
    }
  },
  {
    name: "a member's own prayer requests",
    async seed({ prayer }) {
      const authorUserId = randomUUID();
      const save = (visibility: "private" | "public") =>
        savePrayer(prayer, {
          title: "Synthetic",
          visibility,
          authorUserId,
          approved: false
        });
      const rows = await writeRows(() => save("private"));
      await at(rowTimes[1], () => save("public"));
      return {
        rows,
        read: (page) =>
          prayer.listByAuthor(authorUserId, { ...page, visibility: "private" })
      };
    }
  },
  {
    name: "prayer requests shared with a group's members",
    async seed({ prayer }) {
      const groupId = marker();
      const save = (group: string) =>
        savePrayer(prayer, {
          title: "Synthetic",
          visibility: "group",
          groupId: group
        });
      const rows = await writeRows(() => save(groupId));
      await at(rowTimes[1], () => save(marker()));
      return {
        rows,
        read: (page) =>
          prayer.listSharedForMember({ ...page, visibility: "group", groupId })
      };
    }
  }
];

/**
 * The page is taken from the requests the admin may see. It was taken
 * first and filtered after, so an admin whose requests all came after
 * others' was shown none of them.
 */
async function expectCareScopePaged({ care, adminId }: Repositories) {
  const query = marker();
  const save = (level: CarePrivacyLevel, assignee?: string) =>
    saveCareRequest(care, randomUUID(), query, level, assignee);
  const saved = {
    pastoral: await at(rowTimes[0], () => save("pastoral_only")),
    assignedToAdmin: await at(rowTimes[1], () => save("assigned_team", adminId)),
    unassignedTeam: await at(rowTimes[2], () => save("assigned_team")),
    restricted: await at(rowTimes[4], () => save("admin_restricted"))
  };
  const seenBy = async (role: AdminRole) => {
    const scope = careRequestScope({
      id: adminId,
      name: "Synthetic Admin",
      role
    });
    const ids: string[] = [];
    let cursor: string | undefined;
    do {
      const page = await care.list(
        { limit: 1, query, ...(cursor ? { cursor } : {}) },
        scope
      );
      expect(page.items).toHaveLength(1);
      ids.push(page.items[0]!.id);
      cursor = page.nextCursor ?? undefined;
    } while (cursor);
    return ids.sort();
  };
  await expect(seenBy("owner")).resolves.toEqual(Object.values(saved).sort());
  await expect(seenBy("pastor")).resolves.toEqual(
    [saved.pastoral, saved.assignedToAdmin, saved.unassignedTeam].sort()
  );
  await expect(seenBy("viewer")).resolves.toEqual([saved.assignedToAdmin]);
}

describe("people list pages in memory", () => {
  const withRepositories = (test: (all: Repositories) => Promise<void>) => {
    const audit = new InMemoryAuditRepository();
    return test({
      members: new InMemoryMemberRepository(audit),
      newcomers: new InMemoryNewcomerRepository(audit),
      care: new InMemoryCareRepository(audit),
      prayer: new InMemoryPrayerRepository(audit, testNotificationOutbox()),
      adminId: randomUUID()
    });
  };

  itPagesOnceThrough(lists, withRepositories);

  it("pages only the care requests an admin may see", () =>
    withRepositories(expectCareScopePaged));
});

describeIfDatabase("people list pages in Postgres", () => {
  const managed = testDatabaseUrl ? createManagedDb(testDatabaseUrl) : null;
  afterAll(() => managed?.close());

  const withRepositories = (test: (all: Repositories) => Promise<void>) =>
    rolledBack(managed!.db, async (db) => {
      const adminId = randomUUID();
      await db.insert(adminUsers).values({
        id: adminId,
        email: `${adminId}@example.com`,
        name: "Synthetic Admin",
        passwordHash: "not-a-password-hash"
      });
      await test({
        members: new PostgresMemberRepository(db),
        newcomers: new PostgresNewcomerRepository(db),
        care: new PostgresCareRepository(db),
        prayer: new PostgresPrayerRepository(db),
        adminId
      });
    });

  itPagesOnceThrough(lists, withRepositories);

  it("pages only the care requests an admin may see", () =>
    withRepositories(expectCareScopePaged));
});
