import {
  newcomerCreateRequestSchema,
  type AdminUser,
  type CarePrivacyLevel
} from "@mbc/api-contracts";
import { eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import type { CareRepository } from "../src/modules/care/care.repository.js";
import { CareService } from "../src/modules/care/care.service.js";
import { InMemoryCareRepository } from "../src/modules/care/in_memory_care.repository.js";
import { PostgresCareRepository } from "../src/modules/care/postgres_care.repository.js";
import { InMemoryNewcomerRepository } from "../src/modules/newcomers/in-memory-newcomer.repository.js";
import type { NewcomerRepository } from "../src/modules/newcomers/newcomer.repository.js";
import { NewcomerService } from "../src/modules/newcomers/newcomer.service.js";
import { PostgresNewcomerRepository } from "../src/modules/newcomers/postgres-newcomer.repository.js";
import { readEndOfChurchDay } from "../src/modules/settings/church_time_zone.js";
import { createDbFromConnectionString } from "../src/shared/db/client.js";
import { careRequests } from "../src/shared/db/schema/care.js";
import { newcomerProfiles } from "../src/shared/db/schema/newcomers.js";

/**
 * A newcomer and a care request each have one day to contact them next. It
 * is due from the start of that church day, and writing a contact down ends
 * it; a later day stays.
 */
const today = "2026-07-13T19:00:00.000Z";
const tomorrow = "2026-07-14T19:00:00.000Z";
const endOfToday = async () => new Date("2026-07-14T07:00:00.000Z");
const newcomerName = "Synthetic Next Contact Newcomer";
const memberName = "Synthetic Next Contact Member";
const databaseUrl = process.env.TEST_DATABASE_URL;

type Stores = {
  newcomers: NewcomerRepository;
  care: CareRepository;
  close: () => Promise<void>;
};

const inMemory = (): Stores => {
  const audit = new InMemoryAuditRepository();
  return {
    newcomers: new InMemoryNewcomerRepository(audit),
    care: new InMemoryCareRepository(audit),
    close: async () => {}
  };
};
const postgres = (): Stores => {
  const db = createDbFromConnectionString(databaseUrl!);
  return {
    newcomers: new PostgresNewcomerRepository(db),
    care: new PostgresCareRepository(db),
    close: async () => {
      await db
        .delete(newcomerProfiles)
        .where(eq(newcomerProfiles.displayName, newcomerName));
      await db
        .delete(careRequests)
        .where(eq(careRequests.memberDisplayName, memberName));
      await db.$client.end();
    }
  };
};

describe.each([
  { store: "in memory", open: inMemory },
  ...(databaseUrl ? [{ store: "in Postgres", open: postgres }] : [])
])("the next contact, $store", ({ open }) => {
  let stores: Stores;
  afterEach(() => stores.close());

  it("counts a newcomer until they are contacted or ended", async () => {
    stores = open();
    const service = new NewcomerService(
      stores.newcomers,
      { userExists: async () => true },
      endOfToday
    );
    const before = await service.countDue();
    const add = async (nextFollowUpAt: string) => {
      const { id } = await service.create(
        newcomerCreateRequestSchema.parse({
          clientRequestId: randomUUID(),
          displayName: newcomerName,
          email: "synthetic@example.com"
        })
      );
      await service.update(id, { nextFollowUpAt }, null);
      return id;
    };
    const contact = (id: string) =>
      service.createFollowUp(id, null, {
        clientRequestId: randomUUID(),
        note: "Synthetic call."
      });
    const [due, later, ended] = [
      await add(today),
      await add(tomorrow),
      await add(today)
    ];
    await service.update(ended, { status: "closed" }, null);
    expect(await service.countDue()).toBe(before + 1);

    await contact(due);
    await contact(later);
    expect(await service.countDue()).toBe(before);
    expect(await service.getById(due)).toMatchObject({
      status: "contacted",
      nextFollowUpAt: null
    });
    expect(await service.getById(later)).toMatchObject({
      status: "contacted",
      nextFollowUpAt: tomorrow
    });
  });

  it("counts care only at the levels the role may see", async () => {
    stores = open();
    const service = new CareService(stores.care, noAdmins, endOfToday);
    const counts = async () => [
      await service.countDue("owner"),
      await service.countDue("pastor"),
      await service.countDue("viewer")
    ];
    const [owner, pastor] = (await counts()) as [number, number, number];
    const actor = { id: randomUUID(), name: "Owner", role: "owner" } as const;
    const add = async (privacyLevel: CarePrivacyLevel) => {
      const { id } = await service.createForMember(
        {
          id: randomUUID(),
          displayName: memberName,
          email: "synthetic@example.com"
        },
        {
          clientRequestId: randomUUID(),
          title: "Synthetic request",
          body: "Synthetic body",
          privacyLevel
        }
      );
      await service.updateForAdmin(id, { nextFollowUpAt: today }, actor);
      return id;
    };
    const pastoral = await add("pastoral_only");
    const restricted = await add("admin_restricted");
    expect(await counts()).toEqual([owner + 2, pastor + 1, 0]);

    await service.updateForAdmin(restricted, { status: "resolved" }, actor);
    await stores.care.createFollowUp(
      {
        careRequestId: pastoral,
        authorAdminUserId: null,
        authorName: actor.name,
        note: "Synthetic visit.",
        clientRequest: { id: randomUUID(), requestHash: "synthetic" }
      },
      2,
      { status: "in_progress", nextFollowUpAt: null },
      () => []
    );
    expect(await counts()).toEqual([owner, pastor, 0]);
    expect(await service.getForAdmin(pastoral, actor)).toMatchObject({
      status: "in_progress",
      nextFollowUpAt: null,
      version: 3
    });
  });
});

it("ends the day by the church's clock", async () => {
  const settings = {
    getByKey: async () => ({ value: "America/Los_Angeles" }) as never
  };
  expect(
    (await readEndOfChurchDay(settings, new Date("2026-07-14T03:00:00Z"))).toISOString()
  ).toBe("2026-07-14T07:00:00.000Z");
});

const noAdmins = {
  listActiveUsersWithPermission: async (): Promise<AdminUser[]> => [],
  findActiveUserWithPermission: async (): Promise<AdminUser | null> => null
};
