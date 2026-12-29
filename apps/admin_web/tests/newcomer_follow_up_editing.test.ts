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
  // The backend keeps the newcomer and moves it on after a contact.
  let stored = { ...newcomer };
  api.on("GET /newcomers", () => ({ items: [stored], nextCursor: null }));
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

const writes = () =>
  api.sent
    .filter(({ method }) => method !== "GET")
    .map(({ method, body }) => [method, body] as const);

describe("saving a newcomer and a contact with one press", () => {
  test("sends the note, then only what the admin changed", async () => {
    const page = openEditor();
    page.form.assigneeName = "Deacon Lee";
    page.contactForm.note = " Called on Sunday ";
    page.saveNewcomer();
    await api.settle(40);

    expect(writes()).toEqual([
      ["POST", { clientRequestId: expect.any(String), note: "Called on Sunday" }],
      ["PATCH", { assigneeName: "Deacon Lee" }]
    ]);
    // The note moved the newcomer on; the form did not send "new" back.
    expect(page.form.status).toBe("contacted");
    expect(page.contactForm.note).toBe("");
    expect(page.editor.isDirty.value).toBe(false);
    expect(page.canSave.value).toBe(false);
  });

  test("a failed update keeps the edits and does not send the note again", async () => {
    const page = openEditor();
    let failures = 1;
    api.on("PATCH /newcomers/newcomer-1", ({ body }) => {
      if (failures-- > 0) throw new FailedAnswer(503, "service_unavailable");
      return { ...newcomer, ...(body as object) };
    });
    page.form.status = "closed";
    page.contactForm.note = "Moved away";
    page.saveNewcomer();
    await api.settle(40);
    expect(page.mutationErrorMessage.value).not.toBe("");
    expect(page.form.status).toBe("closed");

    page.saveNewcomer();
    await api.settle(40);
    expect(writes().map(([method]) => method)).toEqual(["POST", "PATCH", "PATCH"]);
    expect(page.selectedNewcomer.value?.status).toBe("closed");
  });

  test("a failed note keeps everything typed and changes nothing", async () => {
    const page = openEditor();
    api.on("POST /newcomers/newcomer-1/follow-ups", () => {
      throw new FailedAnswer(503, "service_unavailable");
    });
    page.form.assigneeName = "Deacon Lee";
    page.contactForm.note = "Half a note";
    page.saveNewcomer();
    await api.settle(40);

    expect(writes().map(([method]) => method)).toEqual(["POST"]);
    expect(page.contactForm.note).toBe("Half a note");
    expect(page.form.assigneeName).toBe("Deacon Lee");
    page.drawer.value = false;
    expect(page.editor.confirmOpen.value).toBe(true);
  });

  test("a saved note is not offered again when the newcomer cannot be read back", async () => {
    const page = openEditor();
    api.on("GET /newcomers/newcomer-1", () => {
      throw new FailedAnswer(503, "service_unavailable");
    });
    page.contactForm.note = "Called on Sunday";
    page.saveNewcomer();
    await api.settle(40);

    expect(page.contactForm.note).toBe("");
    expect(page.mutationErrorMessage.value).toBe("");
    expect(useAdminToast().state.value.message).toBe("Changes saved.");
    // The reloaded list still told the new status.
    expect(page.form.status).toBe("contacted");
    page.saveNewcomer();
    await api.settle();
    expect(writes()).toHaveLength(1);
  });
});
