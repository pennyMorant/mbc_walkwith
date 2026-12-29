import { randomUUID } from "node:crypto";
import type { AiService } from "../src/modules/ai/ai.service.js";
import { eq, inArray } from "drizzle-orm";
import { afterEach, describe, expect, it, vi } from "vitest";

import { AiManagementService } from "../src/modules/ai/ai-management.service.js";
import { AuditService } from "../src/modules/audit/audit.service.js";
import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { PostgresAuditRepository } from "../src/modules/audit/postgres-audit.repository.js";
import { ContentLocalizationService } from "../src/modules/content-localization/content-localization.service.js";
import { PostgresContentLocalizationRepository } from "../src/modules/content-localization/postgres-content-localization.repository.js";
import { lifePostImageUploadAudit } from "../src/modules/life/life_post_image_upload.js";
import { PostgresMediaRepository } from "../src/modules/media/postgres-media.repository.js";
import { InMemoryPushRepository } from "../src/modules/notifications/in-memory-push.repository.js";
import type { NotificationInboxService } from "../src/modules/notifications/notification-inbox.service.js";
import { NotificationService } from "../src/modules/notifications/notification.service.js";
import { PostgresNotificationDeliveryRepository } from "../src/modules/notifications/postgres-notification-delivery.repository.js";
import { InMemoryMemberRepository } from "../src/modules/members/in-memory-member.repository.js";
import type { MemberService } from "../src/modules/members/member.service.js";
import { PostgresSettingsRepository } from "../src/modules/settings/postgres-settings.repository.js";
import { createManagedDb, type AppDb } from "../src/shared/db/client.js";
import { auditLogs } from "../src/shared/db/schema/audit.js";
import { lifePostTranslations } from "../src/shared/db/schema/content_localization.js";
import { publicPosts } from "../src/shared/db/schema/life.js";
import {
  mediaAssets,
  mediaObjectCleanupTasks
} from "../src/shared/db/schema/media.js";
import { notificationDeliveryTasks } from "../src/shared/db/schema/notifications.js";
import { appSettings } from "../src/shared/db/schema/settings.js";
import {
  newClientRequest,
  newClientRequestColumns
} from "./client_request_test_helpers.js";
import { testConfig } from "./route_test_harness.js";

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
const describeIfDatabase = testDatabaseUrl ? describe : describe.skip;

const translatedTitle = "Synthetic translated title kept out of audit rows.";
const apiKey = "synthetic-provider-key-kept-out-of-audit-rows";
const auditDown = new Error("audit store unavailable");

function failNextAudit() {
  return vi
    .spyOn(PostgresAuditRepository.prototype, "recordAll")
    .mockRejectedValueOnce(auditDown);
}

/**
 * A change and its audit row commit in one transaction: when the audit
 * insert fails the change rolls back, and the retry makes it once and audits
 * it once.
 */
describeIfDatabase("admin operation audits in Postgres", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function withDb(
    run: (fixture: {
      db: AppDb;
      actor: string;
      audits: () => Promise<(typeof auditLogs.$inferSelect)[]>;
    }) => Promise<void>
  ) {
    const { db, close } = createManagedDb(testDatabaseUrl!);
    const actor = randomUUID();
    try {
      await run({
        db,
        actor,
        audits: () =>
          db.select().from(auditLogs).where(eq(auditLogs.actorUserId, actor))
      });
    } finally {
      await db.delete(auditLogs).where(eq(auditLogs.actorUserId, actor));
      await close();
    }
  }

  it("saves a manual translation with its audit row or not at all", () =>
    withDb(async ({ db, actor, audits }) => {
      const [post] = await db
        .insert(publicPosts)
        .values({
          ...newClientRequestColumns(),
          type: "announcement",
          title: "Synthetic",
          body: "Synthetic body",
          revision: 3
        })
        .returning();
      const repository = new PostgresContentLocalizationRepository(db);
      const service = new ContentLocalizationService(repository);
      const save = (sourceVersion: number) =>
        service.saveByAdmin(
          "life_post",
          post!.id,
          {
            locale: "es",
            sourceVersion,
            source: "admin",
            fields: { title: translatedTitle },
            provider: null,
            model: null
          },
          // What the service read before the write: always current here, so
          // only the transaction can see that the source moved on.
          {
            async get() {
              return {
                version: sourceVersion,
                publishPermission: null,
                sourceFields: {},
                allowedFields: ["title"]
              };
            }
          },
          actor
        );
      const stored = () =>
        db
          .select()
          .from(lifePostTranslations)
          .where(eq(lifePostTranslations.lifePostId, post!.id));
      try {
        await expect(save(2)).rejects.toMatchObject({
          code: "content_localization_source_changed",
          statusCode: 409
        });
        failNextAudit();
        await expect(save(3)).rejects.toThrow("audit store unavailable");
        expect(await stored()).toEqual([]);
        expect(await audits()).toEqual([]);

        await save(3);
        expect(await stored()).toHaveLength(1);
        const rows = await audits();
        expect(rows).toMatchObject([
          {
            action: "content_localization.update",
            resourceType: "life_post",
            resourceId: post!.id,
            afterJson: {
              locale: "es",
              sourceVersion: 3,
              source: "admin",
              fields: ["title"]
            }
          }
        ]);
        expect(JSON.stringify(rows)).not.toContain(translatedTitle);
      } finally {
        await db.delete(publicPosts).where(eq(publicPosts.id, post!.id));
      }
      await expect(save(3)).rejects.toMatchObject({
        code: "content_localization_resource_not_found"
      });
    }));

  it("saves AI provider, policy and budget with their audit rows or not at all", () =>
    withDb(async ({ db, actor, audits }) => {
      const key = "ai.runtime";
      await db.delete(appSettings).where(eq(appSettings.key, key));
      const newService = () =>
        new AiManagementService(
          testConfig,
          new PostgresSettingsRepository(db),
          new AuditService(new PostgresAuditRepository(db)),
          { setProviderResolver() {} } as unknown as AiService
        );
      const service = newService();
      const view = async (target: AiManagementService) => {
        const { providers, policies, budget } = await target.overview();
        return { providers, policies, budget };
      };
      const changes = [
        () =>
          service.saveProvider(
            {
              id: "synthetic",
              label: "Synthetic",
              type: "openai_compatible",
              enabled: true,
              baseUrl: "https://relay.example.com/v1",
              apiKey,
              defaultModel: "synthetic-model"
            },
            actor
          ),
        () =>
          service.savePolicy(
            {
              capability: "admin_drafts",
              providerId: "synthetic",
              model: "synthetic-model",
              fallbackProviderId: null,
              fallbackModel: null,
              maxOutputTokens: 700,
              timeoutMs: 20_000
            },
            actor
          ),
        async () => {
          const { budget } = await service.overview();
          return service.saveBudget(
            { ...budget, monthlyTokenLimit: 12_345 },
            actor
          );
        }
      ];
      try {
        for (const [index, change] of changes.entries()) {
          const before = await view(service);
          failNextAudit();
          await expect(change()).rejects.toThrow("audit store unavailable");
          expect(await view(service)).toEqual(before);
          expect((await view(newService())).budget).toEqual(
            before.budget
          );
          expect(await audits()).toHaveLength(index);

          await change();
          expect(await view(service)).not.toEqual(before);
          expect(await view(newService())).toEqual(await view(service));
          expect(await audits()).toHaveLength(index + 1);
        }
        const rows = await audits();
        expect(rows.map((row) => row.action).sort()).toEqual([
          "ai.budget.update",
          "ai.policy.update",
          "ai.provider.update"
        ]);
        expect(JSON.stringify(rows)).not.toContain(apiKey);
        expect(JSON.stringify(rows)).not.toContain("encryptedApiKey");
      } finally {
        await db.delete(appSettings).where(eq(appSettings.key, key));
      }
    }));

  it("keeps AI changes that two API processes make at the same time", () =>
    withDb(async ({ db, actor }) => {
      const key = "ai.runtime";
      await db.delete(appSettings).where(eq(appSettings.key, key));
      const newProcess = () =>
        new AiManagementService(
          testConfig,
          new PostgresSettingsRepository(db),
          new AuditService(new PostgresAuditRepository(db)),
          { setProviderResolver() {} } as unknown as AiService
        );
      const processes = [newProcess(), newProcess()];
      try {
        // Both have read the configuration before either changes it.
        await Promise.all(processes.map((item) => item.overview()));
        await Promise.all(
          Array.from({ length: 6 }, (_, index) =>
            processes[index % 2]!.saveProvider(
              {
                id: `synthetic-${index}`,
                label: "Synthetic",
                type: "openai_compatible",
                enabled: true,
                baseUrl: "https://relay.example.com/v1",
                apiKey,
                defaultModel: "synthetic-model"
              },
              actor
            )
          )
        );
        for (const item of processes) {
          const ids = (await item.overview()).providers.map(({ id }) => id);
          expect(ids.filter((id) => id.startsWith("synthetic-")).sort()).toEqual(
            Array.from({ length: 6 }, (_, index) => `synthetic-${index}`)
          );
        }
      } finally {
        await db.delete(appSettings).where(eq(appSettings.key, key));
      }
    }));

  it("lets one of a manual and an automatic translation wait for the other", () =>
    withDb(async ({ db, actor }) => {
      const [post] = await db
        .insert(publicPosts)
        .values({
          ...newClientRequestColumns(),
          type: "announcement",
          title: "S",
          body: "S",
          revision: 3
        })
        .returning();
      const service = new ContentLocalizationService(
        new PostgresContentLocalizationRepository(db)
      );
      const translation = (source: "admin" | "ai", sourceVersion = 3) => ({
        locale: "es" as const,
        sourceVersion,
        source,
        fields: { title: source },
        provider: null,
        model: null
      });
      const directory = {
        async get() {
          return { version: 3, publishPermission: null, sourceFields: {}, allowedFields: ["title"] };
        }
      };
      const saveManual = () =>
        service.saveByAdmin("life_post", post!.id, translation("admin"), directory, actor);
      const saveGenerated = (sourceVersion = 3) =>
        service.saveGenerated(
          "life_post",
          post!.id,
          translation("ai", sourceVersion),
          actor,
          { adminTranslationSavedAt: null }
        );
      try {
        await expect(saveGenerated(2)).rejects.toMatchObject({
          code: "content_localization_source_changed"
        });
        await saveManual();
        await expect(saveGenerated()).rejects.toMatchObject({
          code: "content_localization_translation_changed"
        });
        for (let round = 0; round < 5; round += 1) {
          await db
            .delete(lifePostTranslations)
            .where(eq(lifePostTranslations.lifePostId, post!.id));
          // Whichever commits first, the admin's text is what stays.
          await Promise.allSettled(
            round % 2 === 0
              ? [saveManual(), saveGenerated()]
              : [saveGenerated(), saveManual()]
          );
          expect(await service.list("life_post", post!.id)).toMatchObject([
            { source: "admin" }
          ]);
        }
      } finally {
        await db.delete(publicPosts).where(eq(publicPosts.id, post!.id));
      }
    }));

  it("adds a post image with its audit row or not at all", () =>
    withDb(async ({ db, actor, audits }) => {
      const id = randomUUID();
      const storageKey = `synthetic/${id}.png`;
      const [cleanup] = await db
        .insert(mediaObjectCleanupTasks)
        .values({ mediaAssetId: id, storageKey, reason: "unbound_upload" })
        .returning();
      const create = () =>
        new PostgresMediaRepository(db).create(
          {
            id,
            kind: "image",
            visibility: "public",
            consentStatus: "approved",
            storageKey,
            url: "https://example.com/synthetic.png",
            previewUrl: null,
            originalFileName: "synthetic.png",
            mimeType: "image/png",
            sizeBytes: 1,
            width: null,
            height: null,
            focalX: 50,
            focalY: 50,
            altText: "",
            caption: "",
            copyrightSource: null
          },
          newClientRequest(),
          cleanup!.id,
          (asset) => lifePostImageUploadAudit(actor, asset)
        );
      const counts = async () => [
        (await db.select().from(mediaAssets).where(eq(mediaAssets.id, id)))
          .length,
        (
          await db
            .select()
            .from(mediaObjectCleanupTasks)
            .where(eq(mediaObjectCleanupTasks.mediaAssetId, id))
        ).length
      ];
      try {
        failNextAudit();
        await expect(create()).rejects.toThrow("audit store unavailable");
        // The object is still on the cleanup list, so it gets deleted.
        expect(await counts()).toEqual([0, 1]);

        await create();
        expect(await counts()).toEqual([1, 0]);
        expect(await audits()).toMatchObject([
          {
            action: "life_post.upload_image",
            resourceType: "life_post_image",
            resourceId: id,
            afterJson: { id, originalFileName: "synthetic.png" }
          }
        ]);
      } finally {
        await db.delete(mediaAssets).where(eq(mediaAssets.id, id));
        await db
          .delete(mediaObjectCleanupTasks)
          .where(eq(mediaObjectCleanupTasks.mediaAssetId, id));
      }
    }));

  it("cancels and retries a delivery with their audit rows", () =>
    withDb(async ({ db, actor, audits }) => {
      const devices = new InMemoryPushRepository(
        new InMemoryMemberRepository(new InMemoryAuditRepository())
      );
      const reached = await devices.upsertGuestDevice(guestDevice("reached"));
      const missed = await devices.upsertGuestDevice(guestDevice("missed"));
      const sentTo: string[][] = [];
      const deliveries = new PostgresNotificationDeliveryRepository(db);
      const service = new NotificationService(
        devices,
        deliveries,
        {} as NotificationInboxService,
        {
          // The first push misses one device; later ones reach all.
          async sendToDevices(targets) {
            const ids = targets.map((target) => target.device.id);
            sentTo.push(ids);
            const failed = sentTo.length === 1 ? 1 : 0;
            return {
              attempted: ids.length,
              sent: ids.length - failed,
              failed,
              revokedTokens: 0,
              ...(failed ? { retryDeviceIds: [missed.id] } : {})
            };
          }
        },
        {} as MemberService
      );
      const newTask = async () =>
        (
          await deliveries.createOrGetTask({
            type: "life_post_published",
            channel: "push",
            dedupeKey: `synthetic-${randomUUID()}`,
            audience: "public",
            preferenceKey: "lifePostPublished",
            payload: {
              type: "life_post_published",
              title: "Synthetic",
              body: "Synthetic body",
              data: {}
            },
            recipientCount: 2,
            deviceIds: [reached.id, missed.id],
            nextAttemptAt: new Date()
          })
        ).task.id;
      const automatic = await newTask();
      const cancelled = await newTask();
      const retried = await newTask();
      await db
        .update(notificationDeliveryTasks)
        .set({ status: "failed" })
        .where(eq(notificationDeliveryTasks.id, retried));
      try {
        failNextAudit();
        await expect(service.cancelDelivery(cancelled, actor)).rejects.toThrow(
          "audit store unavailable"
        );
        expect((await deliveries.getTask(cancelled))!.status).toBe("queued");
        await service.cancelDelivery(cancelled, actor);
        expect((await deliveries.getTask(cancelled))!.status).toBe("cancelled");
        await expect(
          service.cancelDelivery(cancelled, actor)
        ).rejects.toMatchObject({ statusCode: 409 });
        expect((await audits()).map((row) => row.action)).toEqual([
          "notification.delivery.cancel"
        ]);

        failNextAudit();
        await expect(service.retryDelivery(retried, actor)).rejects.toThrow(
          "audit store unavailable"
        );
        // Sent but not recorded: failed, so the scheduler does not resend.
        expect(await deliveries.getTask(retried)).toMatchObject({
          status: "failed",
          attempts: 1,
          lastErrorCode: "notification_delivery_unrecorded"
        });
        expect(await audits()).toHaveLength(1);

        await service.retryDelivery(retried, actor);
        // Only the device the first push missed gets the second one.
        expect(sentTo).toEqual([
          expect.arrayContaining([reached.id, missed.id]),
          [missed.id]
        ]);
        expect((await deliveries.getTask(retried))!.status).toBe("sent");
        expect(
          (await audits()).filter(
            (row) => row.action === "notification.delivery.retry_one"
          )
        ).toMatchObject([
          {
            resourceType: "notification_delivery_task",
            resourceId: retried,
            afterJson: { attempted: 1, sent: 1, failed: 0, revokedTokens: 0 }
          }
        ]);

        // An automatic send whose record is lost: the scheduler finishes it
        // with the device the push missed.
        sentTo.length = 0;
        const dedupeKey = (await deliveries.getTask(automatic))!.dedupeKey!;
        await db
          .update(notificationDeliveryTasks)
          .set({ dedupeKey: `${dedupeKey}:en` })
          .where(eq(notificationDeliveryTasks.id, automatic));
        vi.spyOn(deliveries, "markAttemptResult").mockRejectedValueOnce(
          new Error("connection lost")
        );
        await expect(service.deliverQueued(dedupeKey)).rejects.toThrow(
          "connection lost"
        );
        const claim = await deliveries.claimTask(
          automatic,
          "due_retry",
          new Date(Date.now() + 60 * 60_000)
        );
        expect(claim?.pendingDeviceIds).toEqual([missed.id]);
      } finally {
        await db
          .delete(notificationDeliveryTasks)
          .where(inArray(notificationDeliveryTasks.id, [
              automatic,
              cancelled,
              retried
            ]));
      }
    }));
});

function guestDevice(name: string) {
  return {
    installationId: `synthetic-${name}`,
    platform: "ios" as const,
    provider: "fcm" as const,
    pushToken: `synthetic-token-${name}`,
    permissionStatus: "authorized" as const,
    locale: "en",
    appVersion: null
  };
}
