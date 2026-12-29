import { useListQueryHarness } from "./support/list_query_harness";

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createPinia, setActivePinia } from "pinia";

import { uploadLifePostImage } from "../src/core/api/life_posts";
import {
  forgetMediaImages,
  listMediaImages,
  uploadMediaImage
} from "../src/core/api/media";

useListQueryHarness();

const asset = {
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

let library: Array<typeof asset>;
let reads: number;
let readFails: boolean;

beforeEach(() => {
  library = [];
  reads = 0;
  readFails = false;
  forgetMediaImages();
  setActivePinia(createPinia());
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    if ((init?.method ?? "GET") === "GET") {
      reads += 1;
      if (readFails) throw new TypeError("Failed to fetch");
      return Response.json({ data: { items: library, nextCursor: null } });
    }
    library = [asset];
    return Response.json({
      data: String(input).includes("life-posts")
        ? { mediaId: asset.id, imageUrl: asset.url, previewUrl: asset.url }
        : asset
    });
  }) as typeof fetch;
});

// Test files share the module, and with it the images it read.
afterEach(forgetMediaImages);

const picture = () => new File(["a"], "synthetic.png", { type: "image/png" });
const imageIds = async () => (await listMediaImages()).map((image) => image.id);

describe("the images a picker offers", () => {
  test("the pickers of a page share one read", async () => {
    await Promise.all([listMediaImages(), listMediaImages()]);
    await listMediaImages();
    expect(reads).toBe(1);
  });

  for (const [name, upload] of [
    ["Life post", uploadLifePostImage],
    ["media library", uploadMediaImage]
  ] as const) {
    test(`include an image uploaded as a ${name} image`, async () => {
      expect(await imageIds()).toEqual([]);
      await upload(picture(), crypto.randomUUID());
      expect(await imageIds()).toEqual([asset.id]);
    });
  }

  test("are read again after a read failed following an upload", async () => {
    await uploadMediaImage(picture(), crypto.randomUUID());
    readFails = true;
    await expect(listMediaImages()).rejects.toThrow();
    readFails = false;
    expect(await imageIds()).toEqual([asset.id]);
  });
});
