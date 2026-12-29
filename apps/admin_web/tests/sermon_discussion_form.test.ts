import { FailedAnswer, usePageHarness } from "./support/page_harness";

import { describe, expect, test } from "bun:test";
import { nextTick } from "vue";

import { useSermonsPageController } from "../src/features/sermons/composables/use_sermons_page_controller";

const api = usePageHarness();
const time = "2031-03-01T10:00:00.000Z";
const sermon = (id: string, revision = 1) => ({
  id, revision, sourceLocale: "en", title: `Sermon ${id}`, speaker: "Pastor", sermonDate: "2031-03-01",
  series: null, topics: [], primaryReference: null, summary: null, status: "draft", outline: [],
  references: [], transcript: null, reviewMarkdown: null, coverMediaId: null, thumbnailUrl: null,
  audio: { status: "ready" }, durationSeconds: 60, createdAt: time, updatedAt: time
});
const empty = { revision: null, questions: [], actionSteps: [], prayerPrompts: [] };

/** Sermon a has a saved discussion, b none; each save is remembered. */
function server() {
  const saved: Record<string, Record<string, unknown>> = {
    a: { ...empty, revision: 4, questions: [{ id: "q1", prompt: "What stays with you?" }] },
    b: empty
  };
  for (const id of ["a", "b"]) {
    api.on(`GET /sermons/${id}/discussion`, () => saved[id]);
    api.on(`PUT /sermons/${id}/discussion`, ({ body }) => {
      const { expectedRevision, ...content } = body as { expectedRevision: number | null };
      return (saved[id] = { ...content, revision: (expectedRevision ?? -1) + 1 });
    });
    api.on(`PATCH /sermons/${id}`, ({ body }) => ({ ...sermon(id, 2), ...(body as object) }));
  }
}
const writes = () =>
  api.sent.filter(({ method }) => method !== "GET").map(({ method, path }) => `${method} ${path}`);

async function open(id: string) {
  const page = api.runController(useSermonsPageController);
  page.openSermon(sermon(id) as never);
  await api.settle(40);
  return page;
}

describe("a sermon's discussion questions", () => {
  test("are saved with the sermon, before it is published, and only when changed", async () => {
    server();
    const page = await open("a");
    expect(page.discussionForm.questions.map((line) => line.text)).toEqual(["What stays with you?"]);
    expect(page.editor.isDirty.value).toBe(false);
    page.discussionForm.questions.push({ id: "q2", text: " How will you prepare? " }, { id: "q3", text: " " });
    page.publishCurrentSermon();
    await api.settle(40);
    expect(page.sermonMutationErrorMessage.value).toBe("");
    expect(writes()).toEqual(["PUT /sermons/a/discussion", "PATCH /sermons/a"]);
    expect(api.sent.find(({ method }) => method === "PUT")!.body).toEqual({
      expectedRevision: 4,
      questions: [
        { id: "q1", prompt: "What stays with you?" },
        { id: "q2", prompt: "How will you prepare?" }
      ],
      actionSteps: [],
      prayerPrompts: []
    });
    expect(page.discussionForm.questions).toHaveLength(2);
    expect(page.editor.isDirty.value).toBe(false);

    page.saveCurrentSermon();
    await api.settle(40);
    expect(writes().slice(2)).toEqual(["PATCH /sermons/a"]);
  });

  test("follow the sermon that is open", async () => {
    server();
    const page = await open("a");
    page.openSermon(sermon("b") as never);
    await nextTick();
    expect(page.discussionForm.questions).toEqual([]);
    await api.settle(40);
    expect(page.discussionForm.questions).toEqual([]);
    page.discussionForm.prayerPrompts.push({ id: "p", text: "For patience." });
    expect(page.editor.isDirty.value).toBe(true);
    page.saveCurrentSermon();
    await api.settle(40);
    expect(writes()).toEqual(["PUT /sermons/b/discussion", "PATCH /sermons/b"]);
    page.openSermon(sermon("a") as never);
    await api.settle(40);
    expect(page.discussionForm.questions).toHaveLength(1);
    expect(page.discussionForm.prayerPrompts).toEqual([]);
  });

  test("that cannot be saved stop the sermon's save and keep what was typed", async () => {
    server();
    const page = await open("a");
    api.on("PUT /sermons/a/discussion", () => {
      throw new FailedAnswer(409, "sermon_discussion_guide_state_changed", "refresh");
    });
    page.discussionForm.questions[0]!.text = "Edited";
    page.saveCurrentSermon();
    await api.settle(40);
    expect(page.sermonMutationErrorMessage.value).not.toBe("");
    expect(writes()).toEqual(["PUT /sermons/a/discussion"]);
    expect(page.discussionForm.questions[0]!.text).toBe("Edited");
    expect(page.editor.isDirty.value).toBe(true);
  });
});
