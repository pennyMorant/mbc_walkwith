import {
  auditLogListResponseSchema,
  mediaAssetListResponseSchema,
  mediaCleanupListResponseSchema
} from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InMemoryAuditRepository } from "../src/modules/audit/in-memory-audit.repository.js";
import { MediaStorageService } from "../src/modules/media/media-storage.service.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login } from "./route_test_harness.js";

type TestApp = Awaited<ReturnType<typeof buildTestApp>>["app"];
type Context = { app: TestApp; token: string };

const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const upload = ({ app, token }: Context, url: string) =>
  app.inject({
    method: "POST",
    url,
    headers: { ...authorization(token), "content-type": "image/png" },
    payload: png
  });
const uploadToLibrary = (context: Context) =>
  upload(
    context,
    `/v1/admin/media/images?altText=synthetic&clientRequestId=${randomUUID()}`
  );
const failAudit = () =>
  vi
    .spyOn(InMemoryAuditRepository.prototype, "recordAll")
    .mockRejectedValueOnce(new Error("audit store unavailable"));

/**
 * A media change and its audit row commit in one transaction. When the
 * audit write fails, the change rolls back: the request answers a retryable
 * 500, and the retry makes the change once and audits it once. An upload
 * that rolled back deletes the object it stored.
 */
const changes: {
  change: string;
  action: string;
  resourceType: string;
  prepare: (context: Context) => Promise<unknown>;
  send: (context: Context) => ReturnType<typeof uploadToLibrary>;
  before: { assets: string[]; cleanups: string[] };
  after: { assets: string[]; cleanups: string[] };
}[] = [
  {
    change: "an upload",
    action: "media.upload",
    resourceType: "media_asset",
    prepare: async () => undefined,
    send: uploadToLibrary,
    before: { assets: [], cleanups: ["unbound_upload:succeeded:1"] },
    after: {
      assets: ["approved:synthetic"],
      cleanups: ["unbound_upload:succeeded:1"]
    }
  },
  {
    change: "a Life post image",
    action: "life_post.upload_image",
    resourceType: "life_post_image",
    prepare: async () => undefined,
    send: (context) =>
      upload(
        context,
        `/v1/admin/life-posts/images?clientRequestId=${randomUUID()}`
      ),
    before: { assets: [], cleanups: ["unbound_upload:succeeded:1"] },
    after: { assets: ["approved:"], cleanups: ["unbound_upload:succeeded:1"] }
  },
  {
    change: "an edit that withdraws consent",
    action: "media.update",
    resourceType: "media_asset",
    prepare: uploadToLibrary,
    send: async (context) =>
      context.app.inject({
        method: "PATCH",
        url: `/v1/admin/media/${(await library(context))[0]!.id}`,
        headers: authorization(context.token),
        payload: { consentStatus: "restricted", altText: "edited" }
      }),
    before: { assets: ["approved:synthetic"], cleanups: [] },
    after: { assets: ["restricted:edited"], cleanups: [] }
  },
  {
    change: "a cleanup retry",
    action: "media.cleanup.retry",
    resourceType: "media_cleanup_task",
    prepare: async (context) => {
      failAudit();
      vi.spyOn(
        MediaStorageService.prototype,
        "delete"
      ).mockRejectedValueOnce(new Error("storage unavailable"));
      await uploadToLibrary(context);
    },
    send: async (context) =>
      context.app.inject({
        method: "POST",
        url: `/v1/admin/media/cleanup-tasks/${(await cleanupTasks(context))[0]!.id}/retry`,
        headers: authorization(context.token)
      }),
    before: { assets: [], cleanups: ["unbound_upload:failed:1"] },
    after: { assets: [], cleanups: ["unbound_upload:succeeded:2"] }
  }
];

describe("media audit atomicity", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(changes)(
    "rolls $change back with its failed audit and audits the retry once",
    async ({ action, resourceType, prepare, send, before, after }) => {
      const harness = await buildTestApp();
      const { app } = harness;
      const context = { app, token: (await login(app)).accessToken };
      await prepare(context);
      vi.restoreAllMocks();

      failAudit();
      const failed = await send(context);
      expect(failed.statusCode).toBe(500);
      expect(failed.json().error).toMatchObject({ retryable: true });
      expect(await state(context)).toEqual(before);
      expect(await audits(context, resourceType, action)).toEqual([]);

      const retried = await send(context);
      expect(retried.statusCode).toBe(200);
      expect(await state(context)).toEqual(after);
      const rows = await audits(context, resourceType, action);
      expect(rows).toHaveLength(1);
      if (action.startsWith("media.")) {
        expect(rows[0]!.afterJson).toEqual(retried.json().data);
      }
      const serialized = JSON.stringify(rows);
      for (const internal of ["storageKey", "claimedUntil", "nextAttemptAt"]) {
        expect(serialized).not.toContain(internal);
      }
      await harness.close();
    }
  );
});

async function library({ app, token }: Context) {
  return expectResponseData(
    await app.inject({
      method: "GET",
      url: "/v1/admin/media",
      headers: authorization(token)
    }),
    mediaAssetListResponseSchema,
    "media library"
  ).items;
}

async function cleanupTasks({ app, token }: Context) {
  return expectResponseData(
    await app.inject({
      method: "GET",
      url: "/v1/admin/media/cleanup-tasks",
      headers: authorization(token)
    }),
    mediaCleanupListResponseSchema,
    "media cleanup tasks"
  ).items;
}

async function state(context: Context) {
  return {
    assets: (await library(context)).map(
      (asset) => `${asset.consentStatus}:${asset.altText}`
    ),
    cleanups: (await cleanupTasks(context)).map(
      (task) => `${task.reason}:${task.status}:${task.attempts}`
    )
  };
}

async function audits(
  { app, token }: Context,
  resourceType: string,
  action: string
) {
  return expectResponseData(
    await app.inject({
      method: "GET",
      url: `/v1/admin/audit-logs?resourceType=${resourceType}&action=${action}`,
      headers: authorization(token)
    }),
    auditLogListResponseSchema,
    "media audits"
  ).items;
}

function authorization(token: string) {
  return { authorization: `Bearer ${token}` };
}
