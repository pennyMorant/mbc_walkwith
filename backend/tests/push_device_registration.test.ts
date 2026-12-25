import { randomUUID } from "node:crypto";
import { memberCreateRequestSchema } from "@mbc/api-contracts";
import { inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { InMemoryMemberRepository } from "../src/modules/members/in-memory-member.repository.js";
import { PostgresMemberRepository } from "../src/modules/members/postgres-member.repository.js";
import { InMemoryPushRepository } from "../src/modules/notifications/in-memory-push.repository.js";
import { PostgresPushRepository } from "../src/modules/notifications/postgres-push.repository.js";
import { createManagedDb } from "../src/shared/db/client.js";
import { users } from "../src/shared/db/schema/members.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const database = testDatabaseUrl ? createManagedDb(testDatabaseUrl) : null;
const memoryMembers = new InMemoryMemberRepository(new InMemoryAuditRepository());

const modes = [
  {
    mode: "in memory",
    members: memoryMembers,
    push: new InMemoryPushRepository(memoryMembers)
  },
  ...(database
    ? [
        {
          mode: "in Postgres",
          members: new PostgresMemberRepository(database.db),
          push: new PostgresPushRepository(database.db)
        }
      ]
    : [])
];

afterAll(() => database?.close());

describe.each(modes)("push device registration $mode", ({ mode, members, push }) => {
  let userId = "";

  beforeAll(async () => {
    const member = await members.create({
      ...memberCreateRequestSchema.parse({
        clientRequestId: randomUUID(),
        email: `push.${randomUUID()}@example.com`,
        displayName: "Synthetic Member"
      })
    });
    userId = member.id;
  });
  afterAll(async () => {
    await database?.db.delete(users).where(inArray(users.id, [userId]));
  });

  function device(installationId: string, pushToken: string) {
    return {
      installationId,
      pushToken,
      platform: "ios" as const,
      provider: "fcm" as const,
      permissionStatus: "authorized" as const,
      locale: "en" as const,
      appVersion: null
    };
  }

  async function targets(installationId: string) {
    return (await push.listActiveTargets({ audience: "public" }))
      .filter((target) => target.device.installationId === installationId)
      .map((target) => [target.userId, target.device.pushToken]);
  }

  it("signs a member in again on a device whose token changed meanwhile", async () => {
    const installationId = randomUUID();
    const [firstToken, secondToken] = [randomUUID(), randomUUID()];
    const own = await push.upsertMemberDevice({
      ...device(installationId, firstToken),
      userId
    });
    await push.revokeMemberDevice(userId, installationId);
    await push.upsertGuestDevice(device(installationId, secondToken));

    const again = await push.upsertMemberDevice({
      ...device(installationId, secondToken),
      userId
    });

    expect(again).toMatchObject({
      id: own.id,
      pushToken: secondToken,
      revokedAt: null
    });
    expect(await targets(installationId)).toEqual([[userId, secondToken]]);
    // The guest's row went with the token: there is none left to sign out.
    expect(await push.revokeGuestDevice(installationId)).toBe(false);
    expect(await push.revokeMemberDeviceByToken(secondToken)).toBe(true);
    expect(await targets(installationId)).toEqual([]);
  });

  it("settles registrations, sign-outs and cleanups of one device at once", async () => {
    const installationId = randomUUID();
    const tokens = [randomUUID(), randomUUID()] as const;
    await push.upsertMemberDevice({ ...device(installationId, tokens[0]), userId });
    await push.upsertGuestDevice(device(installationId, tokens[1]));
    for (let round = 0; round < 10; round += 1) {
      await Promise.all([
        push.upsertMemberDevice({ ...device(installationId, tokens[1]), userId }),
        push.revokeMemberDevice(userId, installationId),
        push.revokeMemberDeviceByToken(tokens[0]),
        push.upsertMemberDevice({ ...device(installationId, tokens[0]), userId })
      ]);
      await push.upsertGuestDevice(device(installationId, tokens[1]));
    }
    await push.upsertMemberDevice({ ...device(installationId, tokens[1]), userId });
    expect(await targets(installationId)).toEqual([[userId, tokens[1]]]);
  });

  it.runIf(mode === "in Postgres")(
    "unlinks a member's device while a guest registers its installation",
    async () => {
      const installationId = randomUUID();
      const guestToken = randomUUID();
      await push.upsertMemberDevice({
        ...device(installationId, randomUUID()),
        userId
      });
      let unlinked: Promise<unknown> = Promise.resolve();
      await database!.db.transaction(async (transaction) => {
        await new PostgresPushRepository(transaction).upsertGuestDevice(
          device(installationId, guestToken)
        );
        // Does not see the guest's row and waits for it to commit.
        unlinked = push.unlinkMemberDevices(userId);
        await new Promise((resolve) => setTimeout(resolve, 100));
      });
      await unlinked;
      expect(await targets(installationId)).toEqual([[null, guestToken]]);
    }
  );
});
