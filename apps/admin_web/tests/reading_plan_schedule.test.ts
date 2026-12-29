import { usePageHarness } from "./support/page_harness";

import { describe, expect, test } from "bun:test";
import { nextTick } from "vue";

import { useReadingPlansPage } from "../src/features/reading-plans/composables/use_reading_plans_page";
import {
  layOutChapters,
  passageName
} from "../src/features/reading-plans/reading_plan_schedule";

const api = usePageHarness();
const times = { createdAt: "2031-03-01T10:00:00.000Z", updatedAt: "2031-03-01T10:00:00.000Z" };
const names = (days: { references: Parameters<typeof passageName>[0][] }[]) =>
  days.map((day) => day.references.map((passage) => passageName(passage, "zh-Hans")));

describe("chapters laid out over the days", () => {
  test("run on into the next book, the first days taking one more", () => {
    const days = layOutChapters({ fromBook: "jud", fromChapter: 1, toBook: "rev", toChapter: 4, days: 3 })!;
    expect(names(days)).toEqual([
      ["犹大书 1 章", "启示录 1 章"],
      ["启示录 2 章", "启示录 3 章"],
      ["启示录 4 章"]
    ]);
    expect(days[2]!.references[0]).toMatchObject({ startVerse: 1, endVerse: 11 });
  });

  test("are refused backwards, or in too many or too few days", () => {
    const range = { fromBook: "gen", fromChapter: 1, toBook: "gen", toChapter: 50, days: 50 };
    expect(layOutChapters(range)).toHaveLength(50);
    expect(layOutChapters({ ...range, days: 51 })).toBeNull();
    expect(layOutChapters({ ...range, days: 4 })).toBeNull();
    expect(layOutChapters({ ...range, fromBook: "exo" })).toBeNull();
    // The whole Bible fits in a year.
    expect(layOutChapters({ fromBook: "gen", fromChapter: 1, toBook: "rev", toChapter: 22, days: 365 })).toHaveLength(365);
  });

  test("name part of a chapter with its verses", () => {
    const part = { bookId: "jhn", chapter: 3, startVerse: 1, endVerse: 21 };
    expect(passageName(part, "en")).toBe("John 3:1-21");
    expect(passageName({ ...part, endVerse: 36 }, "es")).toBe("Juan 3");
  });
});

describe("the reading plan editor", () => {
  function server() {
    let plan: Record<string, unknown> = {};
    let days: object[] = [];
    const store = (body: Record<string, unknown>) => {
      const { days: sent, clientRequestId: _, ...fields } = body;
      if (sent) {
        days = (sent as object[]).map((day, index) => ({
          id: `d${index}`, planId: "p1", dayNumber: index + 1, ...day, ...times
        }));
      }
      plan = { ...plan, ...fields, id: "p1", durationDays: days.length, ...times };
      return plan;
    };
    api.on("GET /reading-plans", () => ({ items: plan.id ? [plan] : [], nextCursor: null }));
    api.on("GET /reading-plans/p1/days", () => ({ items: days }));
    api.on("GET /reading-plans/assignments", () => ({ items: [], nextCursor: null }));
    api.on("POST /reading-plans", ({ body }) => store(body as never));
    api.on("PATCH /reading-plans/p1", ({ body }) => store(body as never));
  }
  const writes = () => api.sent.filter(({ method }) => method !== "GET");

  test("fills in a book's chapters and a name, and publishes in one request", async () => {
    server();
    const page = api.runController(useReadingPlansPage);
    page.publishPlan();
    expect(page.planErrors.value.range).toHaveLength(1);
    page.schedule.changeRange({ fromBook: "mrk" });
    expect(page.planForm.days).toHaveLength(16);
    const title = page.planForm.title;
    expect(title).toContain("16");
    page.schedule.changeRange({ days: 8 });
    expect(page.planForm.days).toHaveLength(8);
    expect(page.planForm.title).not.toBe(title);
    page.publishPlan();
    await api.settle(40);
    expect(page.planErrorMessage.value).toBe("");
    expect(writes()).toHaveLength(1);
    const body = writes()[0]!.body as { status: string; days: { references: object[] }[] };
    expect(body.status).toBe("published");
    expect(body.days[0]!.references).toMatchObject([
      { bookId: "mrk", chapter: 1, referenceLabel: "马可福音 1 章" },
      { bookId: "mrk", chapter: 2 }
    ]);
    expect(page.selectedPlan.value?.id).toBe("p1");
    expect(page.planEditable.value).toBe(false);
    expect(page.editor.isDirty.value).toBe(false);
  });

  test("typing a number of days through one that does not fit keeps going", () => {
    server();
    const page = api.runController(useReadingPlansPage);
    page.schedule.changeRange({ fromBook: "gen" });
    page.schedule.changeRange({ days: 2 });
    page.savePlan();
    expect(page.planErrors.value.days).toHaveLength(1);
    page.schedule.changeRange({ days: 25 });
    expect(page.planForm.days).toHaveLength(25);
    expect(page.planErrors.value.days).toEqual([]);
  });

  test("asks before a new range replaces a day changed by hand", () => {
    server();
    const page = api.runController(useReadingPlansPage);
    page.schedule.changeRange({ fromBook: "mrk" });
    page.planForm.days[0]!.references[0]!.endVerse = 8;
    page.schedule.changeRange({ days: 8 });
    expect(page.planForm.days).toHaveLength(16);
    expect(page.schedule.waiting.value).toBe(true);
    page.savePlan();
    expect(writes()).toHaveLength(0);
    page.schedule.layOut();
    expect(page.planForm.days).toHaveLength(8);
    expect(page.schedule.waiting.value).toBe(false);
  });

  test("opens a saved plan with its range, and saves one changed day with the rest", async () => {
    server();
    const page = api.runController(useReadingPlansPage);
    page.schedule.changeRange({ fromBook: "jud" });
    page.schedule.changeRange({ toBook: "rev" });
    page.savePlan();
    await api.settle(40);
    const saved = page.selectedPlan.value!;
    page.newPlan();
    expect(page.planForm.days).toEqual([]);
    await nextTick();
    page.selectPlan(saved);
    await api.settle(40);
    await nextTick();
    expect(page.schedule.range.value).toMatchObject({ fromBook: "jud", toBook: "rev", toChapter: 22, days: 23 });
    expect(page.editor.isDirty.value).toBe(false);
    page.planForm.days[1]!.title = "Letters";
    expect(page.editor.isDirty.value).toBe(true);
    page.savePlan();
    await api.settle(40);
    const body = writes().at(-1)!.body as { status: string; days: { title: string }[] };
    expect(body.status).toBe("draft");
    expect(body.days).toHaveLength(23);
    expect(body.days[1]!.title).toBe("Letters");
    expect(page.editor.isDirty.value).toBe(false);
  });

  test("archiving asks about unsaved edits and sends only the status", async () => {
    server();
    const page = api.runController(useReadingPlansPage);
    page.schedule.changeRange({ fromBook: "mrk" });
    page.savePlan();
    await api.settle(40);
    page.planForm.days[0]!.title = "Edited";
    page.changePlanStatus("archived");
    expect(page.editor.confirmOpen.value).toBe(true);
    page.editor.confirmDiscard();
    await api.settle(40);
    expect(writes().at(-1)!.body).toEqual({ status: "archived" });
    expect(page.planForm.days[0]!.title).toBe("");
  });
});
