import { describe, expect, test } from "bun:test";

const read = (path: string) =>
  Bun.file(new URL(`../src/features/groups/${path}`, import.meta.url)).text();

// Each group form and the fields that show its messages.
const forms: Record<string, string[]> = {
  "components/GroupEditorDrawer.vue": ["errors.name"],
  "components/GroupMaterialsPanel.vue": [
    "errors.title",
    "errors.materialId",
    "errors.dueAt"
  ],
  "components/GroupAttendancePanel.vue": [
    "errors.meetingDate",
    "errors.memberUserId"
  ]
};

describe("group forms are checked when Save is pressed", () => {
  test("Save stays pressable and each field can say what is missing", async () => {
    for (const [path, fields] of Object.entries(forms)) {
      const source = await read(path);
      expect(source).not.toMatch(/:disabled="!can(Save|Create|Record)/);
      for (const field of fields) {
        expect(source).toContain(`:error-messages="${field}"`);
      }
    }
  });

  test("the controllers keep one rule list per form, not a validity flag", async () => {
    const page = await read("composables/use_group_ministry_page.ts");
    const activity = await read("composables/use_group_activity_workspace.ts");

    expect(page).not.toMatch(/\bcanSave\b/);
    expect(activity).not.toMatch(/\bcan(CreateMaterial|RecordAttendance)\b/);
    expect(page.match(/useFormCheck\(/g)?.length).toBe(1);
    expect(activity.match(/useFormCheck\(/g)?.length).toBe(2);
  });
});
