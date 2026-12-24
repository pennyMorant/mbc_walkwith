import { describe, expect, it } from "bun:test";
import type { ReadingPlan, ReadingPlanDay } from "@mbc/api-contracts";
import { nextTick, ref } from "vue";

import { useReadingPlanDayForm } from "../src/features/reading-plans/composables/use_reading_plan_day_form";
import {
  nextReadingPlanDayNumber,
  readingPlanCountMessage,
  readingPlanVisibilityAllowsUserType
} from "../src/features/reading-plans/reading_plan_ui_rules";

// Messages read as their keys, so a test can name the rule it expects.
const t = (key: string) => key;

describe("reading plan admin UI rules", () => {
  it("selects the first missing day instead of using list length", () => {
    expect(
      nextReadingPlanDayNumber([{ dayNumber: 1 }, { dayNumber: 3 }], 4)
    ).toBe(2);
    expect(nextReadingPlanDayNumber([], 7)).toBe(1);
  });

  it("moves beyond the schedule when every day exists", () => {
    expect(
      nextReadingPlanDayNumber(
        [{ dayNumber: 1 }, { dayNumber: 2 }, { dayNumber: 3 }],
        3
      )
    ).toBe(4);
  });

  it("keeps members-only assignment controls unavailable to external users", () => {
    expect(readingPlanVisibilityAllowsUserType("members", "external")).toBe(
      false
    );
    expect(readingPlanVisibilityAllowsUserType("members", "member")).toBe(true);
    expect(readingPlanVisibilityAllowsUserType("public", "external")).toBe(
      true
    );
  });

  it("syncs loaded days and clears references when switching plans", async () => {
    const firstPlan = plan("plan_1", 4);
    const selectedPlan = ref<ReadingPlan | null>(firstPlan);
    const loadedDays = ref<ReadingPlanDay[] | undefined>();
    const state = useReadingPlanDayForm(selectedPlan, loadedDays, t);

    loadedDays.value = [day("plan_1", 1), day("plan_1", 3)];
    await nextTick();
    expect(state.dayForm.dayNumber).toBe(2);

    state.dayForm.bookId = "jhn";
    const secondPlan = plan("plan_2", 7);
    selectedPlan.value = secondPlan;
    state.resetForPlan(secondPlan);
    expect(state.dayForm.bookId).toBe("");
    expect(state.dayForm.dayNumber).toBe(1);
  });

  it("says why a count field is not ready", () => {
    expect(readingPlanCountMessage(t, 3)).toBeNull();
    expect(readingPlanCountMessage(t, 0)).toBe("readingPlans.atLeastOne");
    expect(readingPlanCountMessage(t, "" as unknown as number)).toBe(
      "form.required"
    );
  });

  it("marks the day fields only after Save is pressed, and clears on a new plan", () => {
    const selectedPlan = ref<ReadingPlan | null>(plan("plan_1", 3));
    const state = useReadingPlanDayForm(selectedPlan, ref(undefined), t);
    Object.assign(state.dayForm, { dayNumber: 4, startVerse: 5, endVerse: 2 });

    expect(state.dayCheck.errors.value.bookId).toEqual([]);
    expect(state.dayCheck.check()).toBe(false);
    expect(state.dayCheck.errors.value).toEqual({
      dayNumber: ["readingPlans.dayPastPlanEnd"],
      bookId: ["form.required"],
      chapter: [],
      startVerse: [],
      endVerse: ["readingPlans.endVerseBeforeStart"]
    });

    state.resetForNewPlan();
    expect(state.dayCheck.errors.value.bookId).toEqual([]);
  });
});

function plan(id: string, durationDays: number): ReadingPlan {
  return {
    id,
    title: "Plan",
    description: "",
    status: "draft",
    visibility: "public",
    locale: "en",
    durationDays,
    createdAt: "2026-07-13T00:00:00.000Z",
    updatedAt: "2026-07-13T00:00:00.000Z"
  };
}

function day(planId: string, dayNumber: number): ReadingPlanDay {
  return {
    id: `${planId}_${dayNumber}`,
    planId,
    dayNumber,
    title: "",
    description: "",
    references: [
      {
        bookId: "jhn",
        chapter: 1,
        startVerse: 1,
        endVerse: 1,
        referenceLabel: "John 1:1"
      }
    ],
    createdAt: "2026-07-13T00:00:00.000Z",
    updatedAt: "2026-07-13T00:00:00.000Z"
  };
}
