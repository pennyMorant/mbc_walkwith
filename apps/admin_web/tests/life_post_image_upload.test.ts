import { FailedAnswer, usePageHarness } from "./support/page_harness";

import { lifePostSchema } from "@mbc/api-contracts";
import { describe, expect, test } from "bun:test";

import { useLifePostsPageController } from "../src/features/life-posts/composables/use_life_posts_page_controller";

const api = usePageHarness();
const uploaded = {
  mediaId: "0b6f3f8e-4d0a-4c55-9a8e-2f1f6c3d9b21",
  imageUrl: "https://media.example.com/synthetic.png",
  previewUrl: "https://media.example.com/synthetic-small.png"
};
const post = (id: string) =>
  lifePostSchema.parse({
    id,
    revision: 1,
    type: "sunday",
    title: `Synthetic post ${id}`,
    body: "Synthetic body.",
    sort: 0,
    updatedAt: "2026-12-20T00:00:00.000Z"
  });
const picture = () => new File(["a"], "synthetic.png", { type: "image/png" });

/** A post's form with an upload that stays running until `answer`. */
async function openWithRunningUpload(fails = false) {
  let answer!: () => void;
  const answered = new Promise<void>((resolve) => (answer = resolve));
  api.on("POST /life-posts/images", async () => {
    await answered;
    if (fails) throw new FailedAnswer(503, "object_upload_failed");
    return uploaded;
  });
  const page = api.runController(useLifePostsPageController);
  page.openPost(post("a"));
  page.uploadSelectedImage(picture());
  await api.settle();
  expect(page.uploadImageMutation.isPending.value).toBe(true);
  return { page, answer };
}

describe("an image upload stays with the post it was chosen for", () => {
  test("it fills the form of its post", async () => {
    const { page, answer } = await openWithRunningUpload();
    answer();
    await api.settle();
    expect(page.form.imageMediaId).toBe(uploaded.mediaId);
  });

  for (const [name, leave] of [
    ["another post", (page: Page) => page.openPost(post("b"))],
    ["a new post", (page: Page) => page.newPost()],
    ["the same post opened again", (page: Page) => page.openPost(post("a"))]
  ] as const) {
    test(`${name} does not get it, nor its progress`, async () => {
      const { page, answer } = await openWithRunningUpload();
      leave(page);
      await api.settle();
      expect(page.uploadImageMutation.isPending.value).toBe(false);
      answer();
      await api.settle();
      expect(page.form.imageMediaId).toBeNull();
      expect(page.form.imageUrl).toBe("");
      expect(page.editor.isDirty.value).toBe(false);
      expect(page.snackbar.show).toBe(false);
    });
  }

  test("closing the drawer leaves it out", async () => {
    const { page, answer } = await openWithRunningUpload();
    page.drawer.value = false;
    await api.settle();
    answer();
    await api.settle();
    expect(page.form.imageMediaId).toBeNull();
  });

  test("another post does not show its failure", async () => {
    const { page, answer } = await openWithRunningUpload(true);
    page.openPost(post("b"));
    answer();
    await api.settle();
    expect(page.imageUploadErrorMessage.value).toBe("");
  });

  test("a save of the same post meanwhile keeps it", async () => {
    const { page, answer } = await openWithRunningUpload();
    api.on("PATCH /life-posts/a", () => ({ ...post("a"), revision: 2 }));
    page.saveLifePost();
    await api.settle(30);
    expect(page.selectedPost.value?.revision).toBe(2);
    answer();
    await api.settle();
    expect(page.form.imageMediaId).toBe(uploaded.mediaId);
  });
});

type Page = ReturnType<typeof useLifePostsPageController>;
