import { describe, expect, test } from "bun:test";
import { nextTick, reactive } from "vue";

import { useDialogCommandError } from "../src/core/ui/use_dialog_command_error";

function registrationDialogs() {
  const open = reactive({ create: false, edit: false, checkInCode: false });
  const errors = useDialogCommandError({
    create: () => open.create,
    edit: () => open.edit,
    checkInCode: () => open.checkInCode
  });
  return { open, errors };
}

describe("dialog command errors", () => {
  test("shows a page command's error on the page only", () => {
    const { errors } = registrationDialogs();

    errors.capture(null, "Export failed.");

    expect(errors.pageMessage.value).toBe("Export failed.");
    expect(errors.dialogMessages.value).toEqual({
      create: "",
      edit: "",
      checkInCode: ""
    });
  });

  test("shows an open dialog's command error inside that dialog, not behind it", () => {
    const { open, errors } = registrationDialogs();
    open.create = true;

    errors.capture("create", "This event is full.");

    expect(errors.dialogMessages.value.create).toBe("This event is full.");
    expect(errors.dialogMessages.value.edit).toBe("");
    expect(errors.pageMessage.value).toBe("");
  });

  test("drops a dialog's error when the dialog closes", async () => {
    const { open, errors } = registrationDialogs();
    open.edit = true;
    errors.capture("edit", "Party size is too large.");

    open.edit = false;
    await nextTick();
    expect(errors.error.value).toBeNull();
    expect(errors.pageMessage.value).toBe("");

    open.edit = true;
    await nextTick();
    expect(errors.dialogMessages.value.edit).toBe("");
  });

  test("shows a dialog's error on the page when it arrives after the dialog closed", () => {
    const { errors } = registrationDialogs();

    errors.capture("checkInCode", "Rotation failed.");

    expect(errors.dialogMessages.value.checkInCode).toBe("");
    expect(errors.pageMessage.value).toBe("Rotation failed.");
  });

  test("clears every error for a new command", () => {
    const { open, errors } = registrationDialogs();
    open.create = true;
    errors.capture("create", "This event is full.");

    errors.clear();

    expect(errors.dialogMessages.value.create).toBe("");
    expect(errors.pageMessage.value).toBe("");
  });
});

const read = (path: string) =>
  Bun.file(new URL(`../src/${path}`, import.meta.url)).text();

describe("dialog command error display", () => {
  test("AdminDialogActions shows the error above the dialog's buttons", async () => {
    const actions = await read("core/ui/AdminDialogActions.vue");

    expect(actions).toContain("errorMessage?: string;");
    expect(actions).toContain('v-if="errorMessage"');
    expect(actions).toContain('role="alert"');
    expect(actions).toContain(".admin-dialog-actions__error {\n  grid-column: 1 / -1;");
  });

  test("every command dialog passes its command error to AdminDialogActions", async () => {
    const dialogs = await Promise.all(
      [
        "features/life-posts/components/LifeEventRegistrationCreateDialog.vue",
        "features/life-posts/components/LifeEventRegistrationEditDialog.vue",
        "features/life-posts/components/LifeEventCheckInCodeDialog.vue",
        "features/media/components/MediaAssetEditDialog.vue",
        "features/auth/components/AdminPasswordDialog.vue"
      ].map(read)
    );

    for (const source of dialogs) {
      expect(source).toContain(":error-message=");
      expect(source).not.toMatch(/<v-alert[^>]*v-if="(error|errorMessage|changePasswordMutation\.error\.value)"/);
    }
  });

  test("Life registration commands report create, edit and rotation errors in their dialogs", async () => {
    const commands = await read(
      "features/life-posts/composables/use_life_event_registration_commands.ts"
    );
    const card = await read(
      "features/life-posts/components/LifeEventRegistrationsCard.vue"
    );

    expect(commands).toContain("useDialogCommandError<RegistrationDialog>");
    expect(commands).toContain('captureCommandError("create")(error, intent)');
    expect(commands).toContain('onError: captureCommandError("edit")');
    expect(commands).toContain('captureCommandError(intent.rotate ? "checkInCode" : null)');
    expect(card).toContain(':error-message="dialogErrorMessages.create"');
    expect(card).toContain(':error-message="dialogErrorMessages.edit"');
    expect(card).toContain(':error-message="dialogErrorMessages.checkInCode"');
  });
});
