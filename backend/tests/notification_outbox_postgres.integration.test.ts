import { randomUUID } from "node:crypto";
import { lifePostCreateRequestSchema } from "@mbc/api-contracts";
import { eq, inArray, like } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PostgresAuditRepository } from "../src/modules/audit/postgres-audit.repository.js";
import { PostgresLifePostRepository } from "../src/modules/life/postgres-life-post.repository.js";
import { LifePostWriteService } from "../src/modules/life/life_post_write.service.js";
import { PostgresMemberRepository } from "../src/modules/members/postgres-member.repository.js";
import { MemberService } from "../src/modules/members/member.service.js";
import { deliverAfterCommit } from "../src/modules/notifications/deliver_after_commit.js";
import { NotificationInboxService } from "../src/modules/notifications/notification-inbox.service.js";
import { NotificationService } from "../src/modules/notifications/notification.service.js";
import {
  lifePostPublishNotificationKey,
  prayerUpdatePublishedNotificationKey,
  sermonPublishedNotificationKey
} from "../src/modules/notifications/notification_intents.js";
import { PostgresNotificationDeliveryRepository } from "../src/modules/notifications/postgres-notification-delivery.repository.js";
import { PostgresNotificationInboxRepository } from "../src/modules/notifications/postgres-notification-inbox.repository.js";
import { PostgresPushRepository } from "../src/modules/notifications/postgres-push.repository.js";
import type {
  PushMessage,
  PushProvider,
  PushSendTarget
} from "../src/modules/notifications/push.provider.js";
import { PostgresPrayerRepository } from "../src/modules/prayer/postgres-prayer.repository.js";
import { PrayerService } from "../src/modules/prayer/prayer.service.js";
import { PostgresSermonRepository } from "../src/modules/sermons/postgres-sermon.repository.js";
import { PostgresSermonAudioCleanupRepository } from "../src/modules/sermons/postgres_sermon_audio_cleanup.repository.js";
import { SermonAudioStorageService } from "../src/modules/sermons/sermon-audio-storage.service.js";
import { SermonService } from "../src/modules/sermons/sermon.service.js";
import { SermonAudioCleanupService } from "../src/modules/sermons/sermon_audio_cleanup.service.js";
import { type AppDb, createDbFromConnectionString } from "../src/shared/db/client.js";
import { auditLogs } from "../src/shared/db/schema/audit.js";
import { publicPosts } from "../src/shared/db/schema/life.js";
import {
  memberDeviceTokens,
  notificationDeliveryTasks,
  notificationMessages
} from "../src/shared/db/schema/notifications.js";
import { prayerRequests } from "../src/shared/db/schema/prayer.js";
import {
  sermonAudioCleanupTasks,
  sermons
} from "../src/shared/db/schema/sermons.js";
import { seedFeatureSwitches } from "./feature_switch_support.js";
import { noSermonCovers } from "./sermon_cover_media.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;

// Prepares content and returns its notification key and the publish.
type Publishable = { key: string; publish: () => Promise<unknown> };

type Fixture = {
  db: AppDb;
  title: string;
  notifications: NotificationService;
  // Resource ids to delete afterwards.
  sermonIds: string[];
  postIds: string[];
  prayerIds: string[];
};

const silentLog = { info: () => undefined, warn: () => undefined };
const afterGraceMs = 2 * 60 * 1000;

/**
 * Publishing writes its notification messages, inbox items and push
 * delivery tasks in its own transaction. A send that fails after the commit,
 * or never runs, leaves the tasks queued: the due retry the scheduler runs
 * skips them during their grace period and then sends each once. An audit
 * failure rolls the publish back with its queued notification.
 */
const publishes: {
  name: string;
  prepare: (fixture: Fixture) => Promise<Publishable>;
}[] = [
  { name: "a sermon publish", prepare: publishableSermon },
  { name: "a Life post publish", prepare: publishableLifePost },
  { name: "a prayer approval", prepare: approvablePrayer }
];

const pushes: PushMessage[] = [];

describeIfDatabase("publish notification outbox in Postgres", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    pushes.length = 0;
  });

  it.each(publishes)(
    "leaves $name's push queued when the send after the commit fails, then the due retry sends it once",
    ({ prepare }) =>
      withFixture(async (fixture) => {
        const { key, publish } = await prepare(fixture);
        await publish();
        vi.spyOn(
          PostgresNotificationDeliveryRepository.prototype,
          "listQueuedTasks"
        ).mockRejectedValueOnce(new Error("delivery store unavailable"));
        await deliverAfterCommit(silentLog, fixture.notifications, key, {});

        await expectQueuedThenSentOnce(fixture, key);
      })
  );

  it.each(publishes)(
    "leaves $name's push queued when the process stops before the send, then the due retry sends it once",
    ({ prepare }) =>
      withFixture(async (fixture) => {
        const { key, publish } = await prepare(fixture);
        await publish();

        await expectQueuedThenSentOnce(fixture, key);
      })
  );

  it.each(publishes)(
    "rolls $name's queued notification back with its failed audit and sends the retry's once",
    ({ prepare }) =>
      withFixture(async (fixture) => {
        const { key, publish } = await prepare(fixture);
        vi.spyOn(
          PostgresAuditRepository.prototype,
          "record"
        ).mockRejectedValueOnce(new Error("audit store unavailable"));
        await expect(publish()).rejects.toThrow("audit store unavailable");
        await expect(messageCount(fixture, key)).resolves.toBe(0);
        await expect(taskStatuses(fixture, key)).resolves.toEqual([]);

        await publish();
        await deliverAfterCommit(silentLog, fixture.notifications, key, {});
        const statuses = await taskStatuses(fixture, key);
        expect(statuses.length).toBeGreaterThan(0);
        expect(new Set(statuses)).toEqual(new Set(["sent"]));
        expect(pushes).toHaveLength(statuses.length);
        await expect(messageCount(fixture, key)).resolves.toBeGreaterThan(0);

        await retryDue(fixture, key, afterGraceMs);
        expect(pushes).toHaveLength(statuses.length);
      })
  );

  it.each([
    { name: "sermon summary", prepare: publishableSermon },
    { name: "Life post body", prepare: publishableLifePost }
  ])("takes no half emoji from a long $name", ({ prepare }) =>
    withFixture(async (fixture) => {
      // One of the two has the cut inside an emoji, wherever it is.
      for (const start of ["", "a"]) {
        const { key, publish } = await prepare(fixture, start + "😀".repeat(100));
        await publish();
        expect(await messageCount(fixture, key)).toBeGreaterThan(0);
      }
    })
  );
});

async function expectQueuedThenSentOnce(fixture: Fixture, key: string) {
  const queued = await taskStatuses(fixture, key);
  expect(queued.length).toBeGreaterThan(0);
  expect(new Set(queued)).toEqual(new Set(["queued"]));
  expect(pushes).toHaveLength(0);

  // Within the grace period the post-commit send may still be running.
  await retryDue(fixture, key, 0);
  expect(pushes).toHaveLength(0);

  await retryDue(fixture, key, afterGraceMs);
  const sent = await taskStatuses(fixture, key);
  expect(new Set(sent)).toEqual(new Set(["sent"]));
  expect(pushes).toHaveLength(sent.length);

  await retryDue(fixture, key, afterGraceMs);
  expect(pushes).toHaveLength(sent.length);
}

// The scheduler's due retry, limited to this test's tasks: integration files
// share the database and their tasks are not this test's to send.
async function retryDue(fixture: Fixture, key: string, laterMs: number) {
  const own = vi
    .spyOn(PostgresNotificationDeliveryRepository.prototype, "listRetryableTasks")
    .mockImplementation(async function (
      this: PostgresNotificationDeliveryRepository,
      now: Date
    ) {
      own.mockRestore();
      const tasks = await this.listRetryableTasks(now, 1000);
      return tasks.filter((task) => task.dedupeKey.startsWith(`${key}:`));
    });
  await fixture.notifications.retryDueDeliveries(
    20,
    new Date(Date.now() + laterMs)
  );
}

function taskStatuses({ db }: Fixture, key: string) {
  return db
    .select({ status: notificationDeliveryTasks.status })
    .from(notificationDeliveryTasks)
    .where(like(notificationDeliveryTasks.dedupeKey, `${key}:%`))
    .then((rows) => rows.map((row) => row.status));
}

function messageCount({ db }: Fixture, key: string) {
  return db
    .select({ id: notificationMessages.id })
    .from(notificationMessages)
    .where(like(notificationMessages.dedupeKey, `${key}:%`))
    .then((rows) => rows.length);
}

async function withFixture(run: (fixture: Fixture) => Promise<void>) {
  const db = createDbFromConnectionString(testDatabaseUrl!);
  const pushRepository = new PostgresPushRepository(db);
  const installationId = `outbox-${randomUUID()}`;
  // A guest device, so every publish below has a push target.
  await pushRepository.upsertGuestDevice({
    installationId,
    platform: "android",
    provider: "fcm",
    pushToken: `token-${installationId}-abcdefghijklmnopqrstuvwxyz`,
    permissionStatus: "authorized",
    locale: "en",
    appVersion: "1.0.0"
  });
  const fixture: Fixture = {
    db,
    title: `Outbox ${randomUUID()}`,
    notifications: new NotificationService(
      pushRepository,
      new PostgresNotificationDeliveryRepository(db),
      new NotificationInboxService(new PostgresNotificationInboxRepository(db)),
      recordingProvider,
      new MemberService(new PostgresMemberRepository(db))
    ),
    sermonIds: [],
    postIds: [],
    prayerIds: []
  };
  try {
    await run(fixture);
  } finally {
    await cleanUp(fixture, installationId);
  }
}

const recordingProvider: PushProvider = {
  async sendToDevices(targets: PushSendTarget[], message: PushMessage) {
    pushes.push(message);
    return {
      attempted: targets.length,
      sent: targets.length,
      failed: 0,
      revokedTokens: 0
    };
  }
};

async function cleanUp(fixture: Fixture, installationId: string) {
  const { db } = fixture;
  const keys = [
    ...fixture.sermonIds.map(sermonPublishedNotificationKey),
    ...fixture.postIds.map((id) =>
      lifePostPublishNotificationKey({ id, type: "fellowship" })
    ),
    ...fixture.prayerIds.map(prayerUpdatePublishedNotificationKey)
  ];
  for (const key of keys) {
    await db
      .delete(notificationDeliveryTasks)
      .where(like(notificationDeliveryTasks.dedupeKey, `${key}:%`));
    // Its inbox items go with it.
    await db
      .delete(notificationMessages)
      .where(like(notificationMessages.dedupeKey, `${key}:%`));
  }
  const resourceIds = [
    ...fixture.sermonIds,
    ...fixture.postIds,
    ...fixture.prayerIds
  ];
  if (resourceIds.length > 0) {
    await db.delete(auditLogs).where(inArray(auditLogs.resourceId, resourceIds));
  }
  if (fixture.sermonIds.length > 0) {
    await db
      .delete(sermonAudioCleanupTasks)
      .where(inArray(sermonAudioCleanupTasks.sermonId, fixture.sermonIds));
    await db.delete(sermons).where(inArray(sermons.id, fixture.sermonIds));
  }
  if (fixture.postIds.length > 0) {
    await db.delete(publicPosts).where(inArray(publicPosts.id, fixture.postIds));
  }
  if (fixture.prayerIds.length > 0) {
    await db
      .delete(prayerRequests)
      .where(inArray(prayerRequests.id, fixture.prayerIds));
  }
  await db
    .delete(memberDeviceTokens)
    .where(eq(memberDeviceTokens.installationId, installationId));
}

// A sermon with audio and reviewed content, sent for review.
async function publishableSermon(
  fixture: Fixture,
  summary?: string
): Promise<Publishable> {
  const storage = new SermonAudioStorageService({
    newStoragePath: (input) =>
      `memory:${input.sermonId}/${randomUUID()}`,
    saveAudio: async () => undefined,
    deleteAudio: async () => undefined,
    readAudio: () => Promise.reject(new Error("not used"))
  });
  const service = new SermonService(
    new PostgresSermonRepository(fixture.db),
    storage,
    new SermonAudioCleanupService(
      new PostgresSermonAudioCleanupRepository(fixture.db),
      storage,
      new PostgresAuditRepository(fixture.db)
    ),
    noSermonCovers
  );
  const context = (revision: number) => ({
    canPublish: true,
    expectedRevision: revision,
    actorUserId: null
  });
  let sermon = await service.createDraft(
    {
      clientRequestId: randomUUID(),
      title: fixture.title,
      sourceLocale: "en",
      speaker: "Pastor",
      sermonDate: "2026-07-12",
      ...(summary ? { summary } : {})
    },
    null
  );
  fixture.sermonIds.push(sermon.id);
  sermon = (await service.attachAudio(
    sermon.id,
    {
      buffer: Buffer.from("synthetic outbox audio"),
      fileName: "outbox.mp3",
      mimeType: "audio/mpeg"
    },
    context(sermon.revision)
  ))!;
  sermon = (await service.update(
    sermon.id,
    {
      status: "needs_review",
      transcript: {
        text: "Reviewed synthetic transcript.",
        source: "manual_review",
        updatedAt: null
      },
      references: [
        {
          reference: "Romans 8:28",
          verseId: "rom.8.28",
          note: "Main text",
          startSeconds: 10
        }
      ]
    },
    context(sermon.revision)
  ))!;
  const { id, revision } = sermon;
  return {
    key: sermonPublishedNotificationKey(id),
    publish: () => service.publish(id, context(revision))
  };
}

// With a longBody the notification takes its text from the post.
async function publishableLifePost(
  fixture: Fixture,
  longBody?: string
): Promise<Publishable> {
  const service = new LifePostWriteService(
    new PostgresLifePostRepository(fixture.db),
    { assertPublicImageReference: async () => undefined }
  );
  const post = await service.create(
    lifePostCreateRequestSchema.parse({
      clientRequestId: randomUUID(),
      type: "fellowship",
      title: fixture.title,
      body: longBody ?? "Synthetic fellowship details."
    }),
    null
  );
  fixture.postIds.push(post.id);
  return {
    key: lifePostPublishNotificationKey(post),
    publish: () =>
      service.publish(
        post.id,
        {
          visibility: "public",
          notifyApp: true,
          notification: {
            ...(longBody
              ? {}
              : { title: "Fellowship", body: "Synthetic copy." }),
            sourceLocale: "en"
          }
        },
        { canPublish: true, expectedRevision: post.revision, actorUserId: null }
      )
  };
}

async function approvablePrayer(fixture: Fixture): Promise<Publishable> {
  const service = new PrayerService(
    new PostgresPrayerRepository(fixture.db),
    seedFeatureSwitches()
  );
  const request = await service.create(
    {
      clientRequestId: randomUUID(),
      title: fixture.title,
      body: "Synthetic prayer request.",
      visibility: "public",
      submitterName: "Synthetic Member"
    },
    null
  );
  fixture.prayerIds.push(request.id);
  return {
    key: prayerUpdatePublishedNotificationKey(request.id),
    publish: () => service.approve(request.id, { notifyApp: true }, null)
  };
}
