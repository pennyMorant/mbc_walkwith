import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { inArray, like } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";

import type { NotificationMessage } from "../src/modules/notifications/notification-inbox.repository.js";
import { PostgresNotificationInboxRepository } from "../src/modules/notifications/postgres-notification-inbox.repository.js";
import { createDbFromConnectionString } from "../src/shared/db/client.js";
import { users } from "../src/shared/db/schema/members.js";
import { notificationMessages } from "../src/shared/db/schema/notifications.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;
const execFileAsync = promisify(execFile);
const backendRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

describeIfDatabase("notification inbox Postgres event items", () => {
  beforeAll(async () => {
    await execFileAsync("bun", ["run", "db:migrate"], {
      cwd: backendRoot,
      env: { ...process.env, DATABASE_URL: testDatabaseUrl! }
    });
  });

  it("finds each member's item of a business event in any locale's message", async () => {
    const db = createDbFromConnectionString(testDatabaseUrl!);
    const repository = new PostgresNotificationInboxRepository(db);
    const run = randomUUID();
    const memberIds: string[] = [];

    try {
      const [lee, chan, kim] = await Promise.all(
        ["lee", "chan", "kim"].map(async (name) => {
          const [row] = await db
            .insert(users)
            .values({
              email: `${name}-${run}@example.com`,
              displayName: `Synthetic ${name}`
            })
            .returning({ id: users.id });
          memberIds.push(row!.id);
          return row!.id;
        })
      );
      const message = async (locale: string, sourceId: string | null) =>
        (
          await repository.createOrGetMessage({
            type: "sermon_published",
            title: "New sermon",
            body: "A synthetic sermon.",
            sourceType: sourceId === null ? null : "sermon",
            sourceId,
            dedupeKey: `${run}:${sourceId ?? "no-source"}:${locale}`
          })
        ).message;
      const items = async (from: NotificationMessage, userIds: string[]) =>
        new Map(
          (await repository.createMemberItems({ message: from, userIds })).map(
            (item) => [item.userId, item.id]
          )
        );
      const english = await message("en", `sermon-${run}`);
      const chinese = await message("zh-Hans", `sermon-${run}`);
      const otherSermon = await message("en", `other-sermon-${run}`);
      const noSource = await message("en", null);
      const otherNoSource = await message("zh-Hans", null);
      const chineseItems = await items(chinese, [chan!]);
      // The other one deleted their account since the recipients were read.
      const englishItems = await items(english, [lee!, randomUUID()]);
      expect([...englishItems.keys()]).toEqual([lee]);
      await items(otherSermon, [kim!]);
      const noSourceItems = await items(noSource, [kim!]);
      await items(otherNoSource, [kim!]);

      // Lee's item sits in the English message, Chan's in the Chinese one;
      // Kim has an item only for another notification.
      const expected = new Map([
        [lee!, englishItems.get(lee!)!],
        [chan!, chineseItems.get(chan!)!]
      ]);
      await expect(
        repository.listEventItemIds(chinese.id, [lee!, chan!, kim!])
      ).resolves.toEqual(expected);
      await expect(
        repository.listEventItemIds(english.id, [lee!, chan!, kim!])
      ).resolves.toEqual(expected);
      // A later item for the same event, in another locale, is the newest.
      const laterItems = await items(english, [chan!]);
      await expect(
        repository.listEventItemIds(chinese.id, [chan!])
      ).resolves.toEqual(new Map([[chan!, laterItems.get(chan!)!]]));
      // A message without a source counts alone.
      await expect(
        repository.listEventItemIds(noSource.id, [lee!, chan!, kim!])
      ).resolves.toEqual(new Map([[kim!, noSourceItems.get(kim!)!]]));
      await expect(repository.listEventItemIds(english.id, [])).resolves.toEqual(
        new Map()
      );
    } finally {
      await db
        .delete(notificationMessages)
        .where(like(notificationMessages.dedupeKey, `${run}:%`));
      if (memberIds.length > 0) {
        await db.delete(users).where(inArray(users.id, memberIds));
      }
    }
  });
});
