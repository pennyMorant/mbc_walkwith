import { describe, expect, test } from "bun:test";

import { usePageHarness, FailedAnswer } from "./support/page_harness";
import { useNewcomerPage } from "../src/features/newcomers/composables/use_newcomer_page";
import { useAdminToast } from "../src/core/ui/use_admin_toast";

const newcomer = {
  id: "newcomer-1",
  displayName: "Ana",
  status: "new",
  assigneeName: "",
  preferredLanguage: "",
  interest: "",
  createdAt: "2026-05-01T00:00:00.000Z",
  updatedAt: "2026-05-01T00:00:00.000Z"
};

const api = usePageHarness();

function openEditor() {
  // The backend keeps the newcomer and moves it on after a completed follow-up.
  let stored = { ...newcomer };
  api.on("GET /newcomers", () => ({ items: [stored] }));
  api.on("GET /newcomers/newcomer-1", () => stored);
  api.on("PATCH /newcomers/newcomer-1", ({ body }) => {
    stored = { ...stored, ...(body as object) };
    return stored;
  });
  api.on("POST /newcomers/newcomer-1/follow-ups", ({ body }) => {
    stored = { ...stored, status: "contacted" };
    return {
      ...(body as object),
      id: "follow-up-1",
      newcomerId: "newcomer-1",
      createdAt: "2026-05-02T00:00:00.000Z"
    };
  });
  const page = api.runController(useNewcomerPage);
  page.openNewcomer(newcomer as never);
  return page;
}

describe("newcomer profile and follow-up edits", () => {
  test("adding a follow-up keeps unsaved profile edits, and takes the new status", async () => {
    const page = openEditor();
    page.form.assigneeName = "Deacon Lee";
    page.followUpForm.note = "Called on Sunday";
    page.addFollowUp();
    await api.settle(40);

    expect(page.followUpForm.note).toBe("");
    expect(page.form.assigneeName).toBe("Deacon Lee");
    expect(page.form.status).toBe("contacted");
    expect(page.editor.isFormDirty("profile")).toBe(true);
    expect(page.editor.isFormDirty("followUp")).toBe(false);
    page.drawer.value = false;
    expect(page.editor.confirmOpen.value).toBe(true);
    expect(page.selectedNewcomer.value).not.toBeNull();
  });

  test("saving the profile keeps a follow-up being written", async () => {
    const page = openEditor();
    page.form.assigneeName = "Deacon Lee";
    page.followUpForm.note = "Half a note";
    page.saveNewcomer();
    await api.settle(40);

    expect(page.followUpForm.note).toBe("Half a note");
    expect(page.editor.isFormDirty("profile")).toBe(false);
    expect(page.editor.isFormDirty("followUp")).toBe(true);
    page.drawer.value = false;
    expect(page.editor.confirmOpen.value).toBe(true);
  });

  test("a created follow-up is not offered again when the newcomer cannot be read back", async () => {
    const page = openEditor();
    api.on("GET /newcomers/newcomer-1", () => {
      throw new FailedAnswer(503, "service_unavailable");
    });
    page.followUpForm.note = "Called on Sunday";
    page.addFollowUp();
    await api.settle(40);

    expect(page.followUpForm.note).toBe("");
    expect(page.mutationErrorMessage.value).toBe("");
    expect(useAdminToast().state.value.message).toBe("Changes saved.");
    page.addFollowUp();
    await api.settle();
    expect(api.sent.filter((request) => request.method === "POST")).toHaveLength(1);
    page.drawer.value = false;
    expect(page.selectedNewcomer.value).toBeNull();
  });
});
