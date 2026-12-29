import { describe, expect, test } from "bun:test";

import {
  createGroupCatalogFilterForm,
  groupCatalogFilterSnapshot,
  groupEditorPayload,
  groupMaterialFilterSnapshot,
  resetGroupMaterialForm,
  type GroupMaterialForm
} from "../src/features/groups/group_workspace_models";

describe("group workspace models", () => {
  test("keeps group catalog drafts separate from applied filters", () => {
    const form = createGroupCatalogFilterForm();
    form.query = "  fellowship  ";
    form.status = "active";

    expect(groupCatalogFilterSnapshot(form)).toEqual({
      query: "fellowship",
      status: "active",
      visibility: ""
    });
    expect(form.query).toBe("  fellowship  ");
  });

  test("resets group-scoped command forms when the selected group changes", () => {
    const materialForm: GroupMaterialForm = {
      clientRequestId: "sent",
      materialType: "course",
      materialId: "course-1",
      title: "Course",
      status: "completed",
      dueAt: "2026-07-20T19:00"
    };

    resetGroupMaterialForm(materialForm);

    expect(materialForm.clientRequestId).not.toBe("sent");
    expect(materialForm).toEqual({
      clientRequestId: expect.any(String),
      materialType: "manual",
      materialId: "",
      title: "",
      status: "assigned",
      dueAt: ""
    });
  });

  test("normalizes subresource filter snapshots without changing drafts", () => {
    const materials = { status: "assigned" as const, materialType: "course" as const };

    expect(groupMaterialFilterSnapshot(materials)).toEqual(materials);
  });

  test("freezes a normalized group save intent", () => {
    const form = {
      name: "  Grace Group  ",
      description: "  Weekly fellowship  ",
      meetingTime: " Friday ",
      location: " Room 2 ",
      leaderName: " Leader ",
      visibility: "members" as const,
      status: "active" as const,
      capacity: 12.8
    };

    expect(groupEditorPayload(form)).toEqual({
      name: "Grace Group",
      description: "Weekly fellowship",
      meetingTime: "Friday",
      location: "Room 2",
      leaderName: "Leader",
      visibility: "members",
      status: "active",
      capacity: 12
    });
    expect(form.name).toBe("  Grace Group  ");
  });
});
