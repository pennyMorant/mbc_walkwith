import { useListQueryHarness } from "./support/list_query_harness";

import type { AdminPermission } from "@mbc/api-contracts";
import { beforeEach, describe, expect, test } from "bun:test";
import { createPinia, setActivePinia } from "pinia";

import { useAdminAuthStore } from "../src/core/auth/auth_store";

const { mount, settle } = useListQueryHarness();

type Body = Record<string, unknown>;

// The first create's answer is lost; every later request is answered with
// the record.
let sent: Array<{ method: string; body: Body }>;

beforeEach(() => {
  sent = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    if (method === "GET") {
      return Response.json({ data: { items: [], nextCursor: null } });
    }
    const body = JSON.parse(String(init?.body)) as Body;
    sent.push({ method, body });
    if (sent.length === 1) throw new TypeError("Failed to fetch");
    const now = "2026-12-20T00:00:00.000Z";
    return Response.json({
      data: { id: "record-1", revision: 0, ...body, createdAt: now, updatedAt: now }
    });
  }) as typeof fetch;
  setActivePinia(createPinia());
  useAdminAuthStore().$patch({
    permissions: [
      "life_posts:update",
      "reading_plans:manage",
      "sermon_guides:manage"
    ] satisfies AdminPermission[]
  });
});

/**
 * Saves a new record (its answer is lost), saves again, saves the record it
 * got back, then creates another.
 */
async function submitTwiceEditAndCreate(page: {
  create: () => void;
  fill: () => void;
  save: () => void;
}) {
  page.create();
  page.fill();
  page.save();
  await settle(30);
  page.save();
  await settle(30);
  page.save();
  await settle(30);
  page.create();
  await settle();
  page.fill();
  page.save();
  await settle(30);
}

function expectOneIdPerSubmission() {
  expect(sent.map(({ method }) => method)).toEqual(["POST", "POST", "PATCH", "POST"]);
  const [lost, retried, update, next] = sent.map(({ body }) => body) as [Body, Body, Body, Body];
  expect(lost.clientRequestId).toMatch(/^[0-9a-f-]{36}$/);
  expect(retried).toEqual(lost);
  expect(update).not.toHaveProperty("clientRequestId");
  expect(next.clientRequestId).toMatch(/^[0-9a-f-]{36}$/);
  expect(next.clientRequestId).not.toBe(lost.clientRequestId);
}

describe("a create form's submission id stays for a retry and is new afterwards", () => {
  test("Life post", async () => {
    const { useLifePostsPageController } = await import(
      "../src/features/life-posts/composables/use_life_posts_page_controller"
    );
    const page = mount(() => useLifePostsPageController());
    await submitTwiceEditAndCreate({
      create: page.newPost,
      fill: () => {
        page.form.title = "Picnic";
      },
      save: page.saveLifePost
    });
    expectOneIdPerSubmission();
  });

  test("reading plan", async () => {
    const { useReadingPlansPage } = await import(
      "../src/features/reading-plans/composables/use_reading_plans_page"
    );
    const page = mount(() => useReadingPlansPage());
    await submitTwiceEditAndCreate({
      create: page.newPlan,
      fill: () => {
        page.planForm.title = "Gospel of John";
      },
      save: page.savePlan
    });
    expectOneIdPerSubmission();
  });

  test("sermon discussion guide", async () => {
    const { useSermonDiscussionGuidesPage } = await import(
      "../src/features/sermon-discussion-guides/composables/use_sermon_discussion_guides_page"
    );
    const page = mount(() => useSermonDiscussionGuidesPage());
    await submitTwiceEditAndCreate({
      create: page.newGuide,
      fill: () => {
        Object.assign(page.guideForm, { title: "Hope", sermonId: "sermon-1" });
        page.addQuestion();
        page.guideForm.questions[0]!.prompt = "What next?";
      },
      save: page.saveGuide
    });
    expectOneIdPerSubmission();
  });
});
