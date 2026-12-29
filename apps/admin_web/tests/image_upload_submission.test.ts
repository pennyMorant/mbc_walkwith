import { useListQueryHarness } from "./support/list_query_harness";

import type { AdminPermission, MediaAsset } from "@mbc/api-contracts";
import { beforeEach, describe, expect, test } from "bun:test";
import { createPinia, setActivePinia } from "pinia";
import { reactive } from "vue";

import { retryableUpload } from "../src/core/api/retryable_upload";
import { ApiRequestError } from "../src/core/api/api_errors";
import { useAdminAuthStore } from "../src/core/auth/auth_store";

const { mount, settle } = useListQueryHarness();

const picture = (name = "synthetic.png", content = "a") =>
  new File([content], name, { type: "image/png", lastModified: 1 });

const asset: MediaAsset = {
  id: "0b6f3f8e-4d0a-4c55-9a8e-2f1f6c3d9b21",
  kind: "image",
  visibility: "public",
  consentStatus: "approved",
  url: "https://media.example.com/synthetic.png", previewUrl: null,
  originalFileName: "synthetic.png",
  mimeType: "image/png",
  sizeBytes: 1,
  width: null,
  height: null,
  focalX: 50,
  focalY: 50,
  altText: "",
  caption: "",
  copyrightSource: null,
  createdAt: "2026-12-20T00:00:00.000Z",
  updatedAt: "2026-12-20T00:00:00.000Z"
};

// The first upload's answer is lost; later ones are answered.
let uploads: URL[];

beforeEach(() => {
  uploads = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    if ((init?.method ?? "GET") === "GET") {
      return Response.json({ data: { items: [], nextCursor: null } });
    }
    uploads.push(new URL(String(input)));
    if (uploads.length === 1) throw new TypeError("Failed to fetch");
    return Response.json({
      data: uploads.at(-1)!.pathname.includes("life-posts")
        ? { mediaId: asset.id, imageUrl: asset.url, previewUrl: asset.url }
        : asset
    });
  }) as typeof fetch;
  setActivePinia(createPinia());
  useAdminAuthStore().$patch({
    permissions: ["media:manage"] satisfies AdminPermission[]
  });
});

/** Chooses one picture until it is saved, then once more. */
async function expectOneIdPerUpload(choose: (file: File) => unknown) {
  for (let time = 0; time < 3; time += 1) {
    await choose(picture());
    await settle(30);
  }
  const ids = uploads.map((url) => url.searchParams.get("clientRequestId"));
  expect(ids).toHaveLength(3);
  expect(ids[0]).toMatch(/^[0-9a-f-]{36}$/);
  expect(ids[1]).toBe(ids[0]!);
  expect(ids[2]).not.toBe(ids[0]!);
}

describe("choosing an image again after a lost answer sends the same id", () => {
  test("media library", async () => {
    const { useMediaPageController } = await import(
      "../src/features/media/composables/use_media_page_controller"
    );
    const page = mount(() => useMediaPageController());
    await expectOneIdPerUpload(page.upload);
  });

  test("Life post image", async () => {
    const { useLifePostImageState } = await import(
      "../src/features/life-posts/composables/use_life_post_image_state"
    );
    const form = reactive({ imageMediaId: null as string | null, imageUrl: "" });
    const state = mount(() =>
      useLifePostImageState({
        form,
        t: (key) => key,
        showToast: () => {},
        nullableTrimmed: (value) => value.trim() || null
      })
    );
    await expectOneIdPerUpload(state.uploadSelectedImage);
    expect(form.imageMediaId).toBe(asset.id);
  });
});

describe("retryableUpload", () => {
  const refusal = new ApiRequestError("Already sent.", 409, "r", {
    code: "idempotency_conflict",
    nextAction: "refresh"
  });

  function failingWith(error: unknown) {
    const ids: string[] = [];
    const upload = retryableUpload(async (_file, clientRequestId) => {
      ids.push(clientRequestId);
      throw error;
    });
    return {
      ids,
      send: (file: File, altText?: string) => upload(file, altText).catch(() => {})
    };
  }

  test("another file or alt text is another upload", async () => {
    const { ids, send } = failingWith(ApiRequestError.network(new TypeError("lost")));
    await send(picture());
    await send(picture("other.png"));
    await send(picture("synthetic.png", "ab"));
    await send(picture(), "Worship");
    await send(picture());
    expect(new Set(ids.slice(0, 4)).size).toBe(4);
    expect(ids[4]).toBe(ids[0]!);
  });

  test("a refused id is replaced", async () => {
    const { ids, send } = failingWith(refusal);
    await send(picture());
    await send(picture());
    expect(ids[1]).not.toBe(ids[0]!);
  });
});
