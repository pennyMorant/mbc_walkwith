import { FailedAnswer, usePageHarness } from "./support/page_harness";

import { describe, expect, test } from "bun:test";

import { useAdminAuthStore } from "../src/core/auth/auth_store";
import { useLifePostsPageController } from "../src/features/life-posts/composables/use_life_posts_page_controller";

const api = usePageHarness();
const time = "2031-03-01T10:00:00.000Z";

/** A backend holding one post, as each request leaves it. */
function server() {
  let post: Record<string, unknown> = {};
  const state = { publishFails: false };
  const change = (fields: object) =>
    (post = { ...post, ...fields, revision: Number(post.revision ?? -1) + 1, updatedAt: time });
  api.on("POST /life-posts", ({ body }) => {
    const { clientRequestId: _, ...fields } = body as Record<string, unknown>;
    return change({ id: "p1", ...fields });
  });
  api.on("PATCH /life-posts/p1", ({ body }) => change(body as object));
  api.on("POST /life-posts/p1/submit-review", () => change({ status: "needs_review" }));
  api.on("POST /life-posts/p1/publish", ({ body }) => {
    if (state.publishFails) throw new FailedAnswer(500, "internal_error");
    const { visibility, content } = body as { visibility: string; content?: object };
    return change({ ...content, visibility, status: "published" });
  });
  return state;
}
const writes = () =>
  api.sent.filter(({ method }) => method !== "GET").map(({ method, path }) => `${method} ${path}`);

function newPost() {
  const page = api.runController(useLifePostsPageController);
  page.newPost();
  page.form.title = "New Year prayer meeting";
  page.form.body = "January 1, ten o'clock.";
  return page;
}

describe("writing a life post", () => {
  test("one press publishes a new one, for members", async () => {
    server();
    const page = newPost();
    page.publishCurrentLifePost();
    await api.settle(40);
    expect(page.lifePostMutationErrorMessage.value).toBe("");
    expect(writes()).toEqual(["POST /life-posts", "POST /life-posts/p1/publish"]);
    expect(page.selectedPost.value).toMatchObject({ status: "published", visibility: "members", type: "announcement" });
    expect(page.editor.isDirty.value).toBe(false);

    page.form.title = "New Year prayer";
    page.saveLifePost();
    await api.settle(40);
    expect(writes().at(-1)).toBe("PATCH /life-posts/p1");
    expect(page.selectedPost.value).toMatchObject({ status: "published", title: "New Year prayer" });
  });

  test("a failed publish keeps the draft it saved, and pressing again adds no second post", async () => {
    const backend = server();
    const page = newPost();
    page.form.notifyAppOnPublish = true;
    backend.publishFails = true;
    page.publishCurrentLifePost();
    await api.settle(40);
    expect(page.lifePostMutationErrorMessage.value).not.toBe("");
    expect(page.selectedPost.value).toMatchObject({ id: "p1", status: "draft" });
    expect(page.form.notifyAppOnPublish).toBe(true);

    backend.publishFails = false;
    page.publishCurrentLifePost();
    await api.settle(40);
    expect(writes().filter((write) => write === "POST /life-posts")).toHaveLength(1);
    expect(page.selectedPost.value?.status).toBe("published");
  });

  test("who may not publish saves and sends it for review in one press", async () => {
    server();
    const page = newPost();
    useAdminAuthStore().permissions = ["life_posts:read", "life_posts:update"];
    page.publishCurrentLifePost();
    expect(writes()).toEqual([]);
    page.submitCurrentLifePostReview();
    await api.settle(40);
    expect(writes()).toEqual(["POST /life-posts", "POST /life-posts/p1/submit-review"]);
    expect(page.selectedPost.value?.status).toBe("needs_review");
    page.form.title = "Edited";
    page.submitCurrentLifePostReview();
    await api.settle(40);
    expect(writes().slice(2)).toEqual(["PATCH /life-posts/p1", "POST /life-posts/p1/submit-review"]);
  });
});
