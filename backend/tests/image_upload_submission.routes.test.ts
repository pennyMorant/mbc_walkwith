import { randomUUID } from "node:crypto";
import {
  mediaAssetListResponseSchema,
  mediaCleanupListResponseSchema
} from "@mbc/api-contracts";
import { afterEach, describe, expect, it, vi } from "vitest";

import { MediaStorageService } from "../src/modules/media/media-storage.service.js";
import {
  auditRowsFor,
  idempotencyConflict
} from "./client_request_test_helpers.js";
import { expectResponseData } from "./contract_assertions.js";
import { buildTestApp, login } from "./route_test_harness.js";

// A PNG of one IDAT chunk, holding one byte.
const pngOf = (byte: number) =>
  Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 1]),
    Buffer.from("IDAT"),
    Buffer.from([byte, 0, 0, 0, 0])
  ]);
const png = pngOf(1);
// The same name, type and size, but another picture.
const otherPng = pngOf(2);

const uploads = [
  {
    upload: "a library image",
    url: "/v1/admin/media/images",
    idField: "id",
    audit: { action: "media.upload", resourceType: "media_asset" }
  },
  {
    upload: "a Life post image",
    url: "/v1/admin/life-posts/images",
    idField: "mediaId",
    audit: { action: "life_post.upload_image", resourceType: "life_post_image" }
  }
];

/**
 * An upload carries a clientRequestId in its query, and the same upload is
 * the same bytes: sending it again after a lost answer returns the image it
 * created, and leaves one stored object.
 */
describe.each(uploads)("uploading $upload", ({ url, idField, audit }) => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function admin() {
    const { app, close } = await buildTestApp();
    const { accessToken } = await login(app);
    const authorization = `Bearer ${accessToken}`;
    const objects = new Set<string>();
    const put = MediaStorageService.prototype.put;
    const remove = MediaStorageService.prototype.delete;
    const puts = vi
      .spyOn(MediaStorageService.prototype, "put")
      .mockImplementation(async function (
        this: MediaStorageService,
        storageKey,
        content
      ) {
        await put.call(this, storageKey, content);
        objects.add(storageKey);
      });
    vi.spyOn(MediaStorageService.prototype, "delete").mockImplementation(
      async function (this: MediaStorageService, storageKey) {
        await remove.call(this, storageKey);
        objects.delete(storageKey);
      }
    );
    const get = (path: string) =>
      app.inject({ method: "GET", url: path, headers: { authorization } });
    return {
      close,
      objects,
      puts,
      get,
      send: (
        clientRequestId: string | null,
        { file = png, name = "synthetic.png", type = "image/png" } = {}
      ) =>
        app.inject({
          method: "POST",
          url: clientRequestId
            ? `${url}?clientRequestId=${clientRequestId}`
            : url,
          headers: {
            authorization,
            "content-type": type,
            "x-file-name": name
          },
          payload: file
        }),
      assets: async () =>
        expectResponseData(
          await get("/v1/admin/media"),
          mediaAssetListResponseSchema,
          "media"
        ).items.map((asset) => asset.id),
      cleanups: async () =>
        expectResponseData(
          await get("/v1/admin/media/cleanup-tasks"),
          mediaCleanupListResponseSchema,
          "cleanups"
        ).items.map((task) => `${task.reason}:${task.status}`),
      audits: () =>
        auditRowsFor(app, accessToken, audit.action, audit.resourceType)
    };
  }

  it("answers a retried upload with the image it created and stores nothing", async () => {
    const { send, objects, puts, assets, cleanups, audits, get, close } =
      await admin();
    const clientRequestId = randomUUID();
    const first = await send(clientRequestId);
    expect(first.statusCode).toBe(200);
    expect(first.body).not.toContain("clientRequest");
    const id = first.json().data[idField] as string;

    const retried = await send(clientRequestId.toUpperCase());
    expect(retried.statusCode).toBe(200);
    expect(retried.json().data).toEqual(first.json().data);

    expect(puts).toHaveBeenCalledTimes(1);
    expect(objects.size).toBe(1);
    expect(await assets()).toEqual([id]);
    expect(await cleanups()).toEqual([]);
    expect((await get(`/v1/media/${id}/content`)).rawPayload).toEqual(png);
    const rows = await audits();
    expect(rows.map((row) => row.resourceId)).toEqual([id]);
    expect(JSON.stringify(rows)).not.toContain(clientRequestId);
    await close();
  });

  it("keeps one image and its object when copies are in flight at once", async () => {
    const { send, objects, puts, assets, cleanups, audits, get, close } =
      await admin();
    const clientRequestId = randomUUID();
    const answers = await Promise.all([
      send(clientRequestId),
      send(clientRequestId),
      send(clientRequestId)
    ]);
    const ids = answers.map((answer) => {
      expect(answer.statusCode).toBe(200);
      return answer.json().data[idField] as string;
    });

    expect(new Set(ids).size).toBe(1);
    expect(await assets()).toEqual([ids[0]]);
    expect(await audits()).toHaveLength(1);
    // The copies that stored an object of their own deleted only that one.
    expect(objects.size).toBe(1);
    expect(await cleanups()).toEqual(
      Array(puts.mock.calls.length - 1).fill("unbound_upload:succeeded")
    );
    expect((await get(`/v1/media/${ids[0]}/content`)).rawPayload).toEqual(png);
    await close();
  });

  it("refuses the same upload id with another file and stores nothing", async () => {
    const { send, objects, puts, assets, audits, close } = await admin();
    const clientRequestId = randomUUID();
    const id = (await send(clientRequestId)).json().data[idField] as string;

    for (const change of [{ file: otherPng }, { name: "other.png" }]) {
      const refused = await send(clientRequestId, change);
      expect(refused.statusCode).toBe(409);
      expect(refused.json().error).toMatchObject(
        idempotencyConflict({ mediaId: id })
      );
    }

    expect(puts).toHaveBeenCalledTimes(1);
    expect(objects.size).toBe(1);
    expect(await assets()).toEqual([id]);
    expect(await audits()).toHaveLength(1);
    await close();
  });

  it("creates an image for each new upload id and requires one", async () => {
    const { send, assets, puts, close } = await admin();
    const first = await send(randomUUID());
    const second = await send(randomUUID());
    expect((await assets()).sort()).toEqual(
      [first, second].map((answer) => answer.json().data[idField]).sort()
    );
    for (const clientRequestId of [null, "not-a-uuid"]) {
      const refused = await send(clientRequestId);
      expect(refused.statusCode).toBe(400);
      expect(refused.json().error).toMatchObject({ code: "validation_failed" });
    }
    expect(puts).toHaveBeenCalledTimes(2);
    await close();
  });
});
