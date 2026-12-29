import { describe, expect, test } from "bun:test";

const read = (path: string) =>
  Bun.file(new URL(`../src/features/serving/${path}`, import.meta.url)).text();

// Each serving form and the fields that show its messages.
const forms: Record<string, string[]> = {
  "components/ServingTeamDialog.vue": ["errors.name"],
  "components/ServingRoleDialog.vue": ["errors.teamId", "errors.name"],
  "components/ServingAssignmentDialog.vue": [
    "errors.teamId",
    "errors.roleId",
    "errors.userId",
    "errors.title",
    "errors.startsAt",
    "errors.endsAt"
  ],
  "components/ServingAvailabilityDialog.vue": [
    "errors.userId",
    "errors.startsAt",
    "errors.endsAt"
  ],
  "components/ServingCheckInDialog.vue": ["errors.assignmentId", "errors.note"]
};

describe("serving forms are checked when Save is pressed", () => {
  test("Save stays pressable and each field can say what is missing", async () => {
    for (const [path, fields] of Object.entries(forms)) {
      const source = await read(path);
      expect(source).not.toMatch(/:disabled="!can(Create|Save)/);
      for (const field of fields) {
        expect(source).toContain(`:error-messages="${field}"`);
      }
    }
  });

  test("the workspace keeps one rule list per form, not a validity flag", async () => {
    const state = await read("composables/use_serving_workspace_state.ts");

    expect(state).not.toMatch(/\bcan(CreateTeam|CreateRole|CreateAssignment|CreateAvailability|SaveCheckIn)\b/);
    expect(state.match(/useFormCheck\(/g)?.length).toBe(5);
  });
});
