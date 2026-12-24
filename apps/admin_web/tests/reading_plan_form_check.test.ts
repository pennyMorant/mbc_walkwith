import { describe, expect, test } from "bun:test";

const read = (path: string) =>
  Bun.file(
    new URL(`../src/features/reading-plans/${path}`, import.meta.url)
  ).text();

// Each reading plan form and the fields that show its messages.
const forms: Record<string, string[]> = {
  "components/ReadingPlanEditorFields.vue": [
    "errors.title",
    "errors.durationDays"
  ],
  "components/ReadingPlanDaysPanel.vue": [
    "errors.dayNumber",
    "errors.bookId",
    "errors.chapter",
    "errors.startVerse",
    "errors.endVerse"
  ],
  "components/ReadingPlanAssignmentsPanel.vue": [
    "errors.userType",
    "errors.userId"
  ]
};

describe("reading plan forms are checked when Save is pressed", () => {
  test("Save stays pressable and each field can say what is missing", async () => {
    for (const [path, fields] of Object.entries(forms)) {
      const source = await read(path);
      expect(source).not.toMatch(/:disabled="!can(Save|UpsertDay|CreateAssignment)/);
      for (const field of fields) {
        expect(source).toContain(`:error-messages="${field}"`);
      }
    }
    // The person picker marks a missing member like any other field.
    expect(await read("components/ReadingPlanAssignmentsPanel.vue")).toMatch(
      /<AdminMemberPicker[^>]*:error-messages="errors\.userId"/
    );
  });

  test("only the plan's state, not its fields, greys the day and assign buttons", async () => {
    const days = await read("components/ReadingPlanDaysPanel.vue");
    const assignments = await read("components/ReadingPlanAssignmentsPanel.vue");
    const controller = await read("composables/use_reading_plans_page.ts");

    expect(days).toContain(':disabled="!daysEditable || saving"');
    expect(assignments).toContain(':disabled="!planAssignable || saving"');
    expect(controller).not.toMatch(/\bcan(SavePlan|UpsertDay|CreateAssignment)\b/);
    expect(controller).toContain("!dayCheck.check()");
    expect(controller).toContain("!assignmentCheck.check()");
    expect(controller).toContain("!planCheck.check()");
  });
});
