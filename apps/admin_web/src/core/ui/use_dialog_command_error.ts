import { computed, shallowRef, watch } from "vue";

/** A failed command's message and the dialog that sent it (null: the page). */
export type DialogCommandError<Dialog extends string> = {
  dialog: Dialog | null;
  message: string;
};

/**
 * Where a page's command errors show. A command sent from an open dialog
 * fails inside that dialog (`AdminDialogActions` `error-message`), not on
 * the page behind its scrim, and closing the dialog drops its error. The
 * page shows its own commands' errors, and a dialog's error that arrived
 * after the dialog closed.
 *
 * `dialogs` says whether each dialog is open.
 */
export function useDialogCommandError<Dialog extends string>(
  dialogs: Record<Dialog, () => boolean>
) {
  const names = Object.keys(dialogs) as Dialog[];
  const error = shallowRef<DialogCommandError<Dialog> | null>(null);

  for (const dialog of names) {
    watch(
      dialogs[dialog],
      (open) => {
        if (!open && error.value?.dialog === dialog) {
          error.value = null;
        }
      },
      // Every close counts, even one in the same tick as the opening.
      { flush: "sync" }
    );
  }

  const pageMessage = computed(() => {
    const current = error.value;
    if (!current) {
      return "";
    }
    return current.dialog !== null && dialogs[current.dialog]()
      ? ""
      : current.message;
  });

  const dialogMessages = computed(() => {
    const current = error.value;
    return Object.fromEntries(
      names.map((dialog) => [
        dialog,
        current?.dialog === dialog && dialogs[dialog]() ? current.message : ""
      ])
    ) as Record<Dialog, string>;
  });

  return {
    error,
    pageMessage,
    dialogMessages,
    capture(dialog: Dialog | null, message: string) {
      error.value = { dialog, message };
    },
    clear() {
      error.value = null;
    }
  };
}
