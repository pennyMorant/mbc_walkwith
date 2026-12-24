import { randomUUID } from "node:crypto";
import {
  adminNotificationDeliveryListResponseSchema,
  auditLogListResponseSchema,
  sermonAudioCleanupListResponseSchema,
  sermonListResponseSchema,
  sermonSchema
} from "@mbc/api-contracts";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { SermonAudioStorageService } from "../src/modules/sermons/sermon-audio-storage.service.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login } from "./route_test_harness.js";

type TestApp = Awaited<ReturnType<typeof buildTestApp>>["app"];
type InjectResponse = Awaited<ReturnType<TestApp["inject"]>>;

type ChangeContext = {
  app: TestApp;
  adminToken: string;
  // The sermon the change is made to, when it exists beforehand.
  sermon: { id: string; revision: number } | null;
  // The audio cleanup task a retry is sent for.
  cleanupTaskId: string | null;
};

type SermonState = {
  // status, revision and audio status of the synthetic sermon.
  sermons: string[];
  // Its audio cleanup tasks: reason, status and attempts.
  cleanups: string[];
  // Sermon published push delivery tasks.
  deliveries: number;
};

type AuditedChange = {
  change: string;
  action: string;
  resourceType?: string;
  prepare: (context: ChangeContext) => Promise<void>;
  send: (context: ChangeContext) => Promise<InjectResponse>;
  before: SermonState;
  after: SermonState;
  afterJson?: Record<string, unknown>;
};

const title = "Audit atomicity sermon";
// The draft change's one admin submission; each change runs in its own app.
const draftRequestId = randomUUID();
const none = { sermons: [], cleanups: [], deliveries: 0 };

/**
 * A sermon change and its audit row commit in one transaction. When the
 * audit write fails, the change rolls back too, so the request answers 500
 * with nothing changed and the retry, with the same revision, makes the
 * change once and audits it once. A publish sends its push only after the
 * change committed: the failed attempt sends nothing and the retry sends
 * once. An upload whose binding rolled back deletes the object it stored
 * (its unbound_upload task succeeds); a removal or delete that rolled back
 * leaves no cleanup task for audio that is still bound.
 */
const auditedChanges: AuditedChange[] = [
  {
    change: "create-draft",
    action: "sermon.create_local_draft",
    prepare: async () => undefined,
    send: ({ app, adminToken }) =>
      app.inject({
        method: "POST",
        url: "/v1/admin/sermons/local-drafts",
        headers: authorization(adminToken),
        // One submission: the retry after the failed audit sends it again.
        payload: {
          clientRequestId: draftRequestId,
          title,
          speaker: "Pastor",
          sermonDate: "2026-07-12"
        }
      }),
    before: none,
    after: { ...none, sermons: ["draft r0 audio:missing"] }
  },
  {
    change: "update",
    action: "sermon.update",
    prepare: createDraft,
    send: (context) =>
      sermonChange(context, "PATCH", "", { summary: "Edited summary." }),
    before: { ...none, sermons: ["draft r0 audio:missing"] },
    after: { ...none, sermons: ["draft r1 audio:missing"] }
  },
  {
    change: "patch-publish",
    action: "sermon.publish",
    prepare: preparePublishable,
    send: (context) =>
      sermonChange(context, "PATCH", "", { status: "published" }),
    before: { ...none, sermons: ["needs_review r2 audio:ready"] },
    after: { ...none, sermons: ["published r3 audio:ready"], deliveries: 1 },
    afterJson: { notification: { requested: true } }
  },
  {
    change: "publish",
    action: "sermon.publish",
    prepare: preparePublishable,
    send: (context) => sermonChange(context, "POST", "/publish"),
    before: { ...none, sermons: ["needs_review r2 audio:ready"] },
    after: { ...none, sermons: ["published r3 audio:ready"], deliveries: 1 },
    afterJson: { notification: { requested: true } }
  },
  {
    change: "import-local-package",
    action: "sermon.import_local_package",
    prepare: createDraft,
    send: (context) =>
      sermonChange(context, "POST", "/local-package", {
        ...reviewedContent,
        submitForReview: true
      }),
    before: { ...none, sermons: ["draft r0 audio:missing"] },
    after: { ...none, sermons: ["needs_review r1 audio:missing"] }
  },
  {
    change: "submit-review",
    action: "sermon.submit_review",
    prepare: createDraft,
    send: (context) => sermonChange(context, "POST", "/submit-review"),
    before: { ...none, sermons: ["draft r0 audio:missing"] },
    after: { ...none, sermons: ["needs_review r1 audio:missing"] }
  },
  {
    change: "return-draft",
    action: "sermon.return_draft",
    prepare: async (context) => {
      await createDraft(context);
      await expectSermon(context, sermonChange(context, "POST", "/submit-review"));
    },
    send: (context) => sermonChange(context, "POST", "/return-draft"),
    before: { ...none, sermons: ["needs_review r1 audio:missing"] },
    after: { ...none, sermons: ["draft r2 audio:missing"] }
  },
  {
    change: "mark-failed",
    action: "sermon.mark_failed",
    prepare: createDraft,
    send: (context) => sermonChange(context, "POST", "/mark-failed"),
    before: { ...none, sermons: ["draft r0 audio:missing"] },
    after: { ...none, sermons: ["failed r1 audio:missing"] }
  },
  {
    change: "archive",
    action: "sermon.archive",
    prepare: createDraft,
    send: (context) => sermonChange(context, "POST", "/archive"),
    before: { ...none, sermons: ["draft r0 audio:missing"] },
    after: { ...none, sermons: ["archived r1 audio:missing"] }
  },
  {
    change: "delete",
    action: "sermon.delete",
    prepare: async (context) => {
      await createDraft(context);
      await uploadAudio(context, "delete.mp3");
    },
    send: (context) => sermonChange(context, "DELETE", ""),
    before: { ...none, sermons: ["draft r1 audio:ready"] },
    after: { ...none, cleanups: ["sermon_deleted:succeeded:1"] }
  },
  {
    change: "upload-audio",
    action: "sermon.upload_audio",
    prepare: createDraft,
    send: (context) => sendAudio(context, "upload.mp3"),
    before: {
      ...none,
      sermons: ["draft r0 audio:missing"],
      cleanups: ["unbound_upload:succeeded:1"]
    },
    after: {
      ...none,
      sermons: ["draft r1 audio:ready"],
      cleanups: ["unbound_upload:succeeded:1"]
    }
  },
  {
    change: "remove-audio",
    action: "sermon.remove_audio",
    prepare: async (context) => {
      await createDraft(context);
      await uploadAudio(context, "remove.mp3");
    },
    send: (context) => sermonChange(context, "DELETE", "/audio"),
    before: { ...none, sermons: ["draft r1 audio:ready"] },
    after: {
      ...none,
      sermons: ["draft r2 audio:missing"],
      cleanups: ["audio_removed:succeeded:1"]
    }
  },
  {
    change: "cleanup-retry",
    action: "sermon.audio_cleanup.retry",
    resourceType: "sermon_audio_cleanup_task",
    prepare: async (context) => {
      await createDraft(context);
      await uploadAudio(context, "first.mp3");
      vi.spyOn(
        SermonAudioStorageService.prototype,
        "deleteAudio"
      ).mockRejectedValueOnce(new Error("storage unavailable"));
      await uploadAudio(context, "second.mp3");
      vi.restoreAllMocks();
      context.cleanupTaskId = await cleanupTaskId(context);
    },
    send: sendCleanupRetry,
    before: {
      ...none,
      sermons: ["draft r2 audio:ready"],
      cleanups: ["audio_replaced:failed:1"]
    },
    after: {
      ...none,
      sermons: ["draft r2 audio:ready"],
      cleanups: ["audio_replaced:succeeded:2"]
    },
    afterJson: { status: "succeeded", attempts: 2 }
  },
  {
    change: "cleanup-retry-finished",
    action: "sermon.audio_cleanup.retry",
    resourceType: "sermon_audio_cleanup_task",
    prepare: async (context) => {
      await createDraft(context);
      await uploadAudio(context, "first.mp3");
      await uploadAudio(context, "second.mp3");
      context.cleanupTaskId = await cleanupTaskId(context);
    },
    send: sendCleanupRetry,
    before: {
      ...none,
      sermons: ["draft r2 audio:ready"],
      cleanups: ["audio_replaced:succeeded:1"]
    },
    after: {
      ...none,
      sermons: ["draft r2 audio:ready"],
      cleanups: ["audio_replaced:succeeded:1"]
    }
  }
];

describe("sermon audit atomicity", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(auditedChanges)(
    "rolls $change back with its failed audit and audits the retry once",
    async (audited) => {
      const harness = await buildTestApp();
      const { app } = harness;
      const { accessToken: adminToken } = await login(app);
      await registerGuestDevice(app);
      const context: ChangeContext = {
        app,
        adminToken,
        sermon: null,
        cleanupTaskId: null
      };
      await audited.prepare(context);

      const auditWrite = vi
        .spyOn(InMemoryAuditRepository.prototype, "record")
        .mockRejectedValueOnce(new Error("audit store unavailable"));
      const failed = await audited.send(context);
      expect(failed.statusCode).toBe(500);
      expect(failed.json().error).toMatchObject({ retryable: true });
      auditWrite.mockRestore();
      expect(await sermonState(context)).toEqual(audited.before);

      const retried = await audited.send(context);
      expect(retried.statusCode).toBe(200);
      expect(await sermonState(context)).toEqual(audited.after);
      const rows = (
        await auditRows(context, audited.resourceType ?? "sermon")
      ).filter((row) => row.action === audited.action);
      expect(rows).toHaveLength(1);
      if (audited.afterJson) {
        expect(rows[0]?.afterJson).toMatchObject(audited.afterJson);
      }
      expect(JSON.stringify(rows)).not.toContain("storagePath");

      await harness.close();
    }
  );
});

const reviewedContent = {
  transcript: {
    text: "Reviewed synthetic transcript.",
    source: "manual_review",
    updatedAt: null
  },
  outline: [{ title: "Opening", startSeconds: 0, summary: "Opening." }],
  references: [
    {
      reference: "Romans 8:28",
      verseId: "rom.8.28",
      note: "Main text",
      startSeconds: 10
    }
  ]
};

async function createDraft(context: ChangeContext) {
  context.sermon = expectResponseData(
    await context.app.inject({
      method: "POST",
      url: "/v1/admin/sermons/local-drafts",
      headers: authorization(context.adminToken),
      payload: {
        clientRequestId: randomUUID(),
        title,
        speaker: "Pastor",
        sermonDate: "2026-07-12"
      }
    }),
    sermonSchema,
    "audited sermon draft"
  );
}

// A draft with audio and reviewed content, sent for review.
async function preparePublishable(context: ChangeContext) {
  await createDraft(context);
  await uploadAudio(context, "publish.mp3");
  await expectSermon(
    context,
    sermonChange(context, "PATCH", "", {
      ...reviewedContent,
      status: "needs_review"
    })
  );
}

function sermonChange(
  { app, adminToken, sermon }: ChangeContext,
  method: "PATCH" | "POST" | "DELETE",
  path: string,
  payload?: Record<string, unknown>
) {
  return app.inject({
    method,
    url: `/v1/admin/sermons/${sermon!.id}${path}`,
    headers: {
      ...authorization(adminToken),
      "x-sermon-revision": String(sermon!.revision)
    },
    ...(payload ? { payload } : {})
  });
}

function sendAudio({ app, adminToken, sermon }: ChangeContext, name: string) {
  return app.inject({
    method: "POST",
    url: `/v1/admin/sermons/${sermon!.id}/audio`,
    headers: {
      ...authorization(adminToken),
      "content-type": "audio/mpeg",
      "x-file-name": encodeURIComponent(name),
      "x-sermon-revision": String(sermon!.revision)
    },
    payload: Buffer.from(`synthetic audio ${name}`)
  });
}

function uploadAudio(context: ChangeContext, name: string) {
  return expectSermon(context, sendAudio(context, name));
}

async function expectSermon(
  context: ChangeContext,
  response: Promise<InjectResponse>
) {
  context.sermon = expectResponseData(
    await response,
    sermonSchema,
    "prepared sermon change"
  );
}

function sendCleanupRetry({ app, adminToken, cleanupTaskId }: ChangeContext) {
  return app.inject({
    method: "POST",
    url: `/v1/admin/sermons/audio-cleanups/${cleanupTaskId}/retry`,
    headers: authorization(adminToken)
  });
}

async function cleanupTasks({ app, adminToken, sermon }: ChangeContext) {
  return expectResponseData(
    await app.inject({
      method: "GET",
      url: "/v1/admin/sermons/audio-cleanups?limit=50",
      headers: authorization(adminToken)
    }),
    sermonAudioCleanupListResponseSchema,
    "sermon audio cleanups"
  ).items.filter((task) => task.sermonId === sermon?.id);
}

async function cleanupTaskId(context: ChangeContext) {
  const [task] = await cleanupTasks(context);
  return task!.id;
}

// A guest device, so a publish push creates a delivery task.
async function registerGuestDevice(app: TestApp) {
  const response = await app.inject({
    method: "PUT",
    url: "/v1/app/devices/push-token",
    payload: {
      installationId: "sermon-audit-atomicity-device",
      platform: "android",
      provider: "fcm",
      pushToken: "token-sermon-audit-atomicity-abcdefghijklmnopqrstuvwxyz",
      permissionStatus: "authorized",
      locale: "en"
    }
  });
  expect(response.statusCode).toBe(200);
}

async function sermonState(context: ChangeContext): Promise<SermonState> {
  const { app, adminToken } = context;
  const sermons = expectResponseData(
    await app.inject({
      method: "GET",
      url: `/v1/admin/sermons?limit=50&query=${encodeURIComponent(title)}`,
      headers: authorization(adminToken)
    }),
    sermonListResponseSchema,
    "audited sermons"
  ).items;
  const deliveries = expectResponseData(
    await app.inject({
      method: "GET",
      url: "/v1/admin/notifications/deliveries?type=sermon_published",
      headers: authorization(adminToken)
    }),
    adminNotificationDeliveryListResponseSchema,
    "sermon published deliveries"
  ).items;
  return {
    sermons: sermons.map(
      (sermon) =>
        `${sermon.status} r${sermon.revision} audio:${sermon.audio?.status}`
    ),
    cleanups: (await cleanupTasks(context)).map(
      (task) => `${task.reason}:${task.status}:${task.attempts}`
    ),
    deliveries: deliveries.length
  };
}

async function auditRows(
  { app, adminToken }: ChangeContext,
  resourceType: string
) {
  return expectResponseData(
    await app.inject({
      method: "GET",
      url: `/v1/admin/audit-logs?resourceType=${resourceType}&limit=50`,
      headers: authorization(adminToken)
    }),
    auditLogListResponseSchema,
    `${resourceType} audit`
  ).items;
}

function authorization(token: string) {
  return { authorization: `Bearer ${token}` };
}
