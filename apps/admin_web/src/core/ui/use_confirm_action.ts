import { computed, ref, shallowRef } from "vue";

export type ConfirmRequest = {
  title: string;
  message: string;
  confirmLabel: string;
  /** What not going on is called; "Cancel" unless the action is a cancelling. */
  cancelLabel?: string;
  color?: string;
  icon?: string;
  action: () => void;
};

/** A text with its names put in: "Delete “{name}”?". */
export function withNames(text: string, names: Record<string, string>) {
  return text.replace(/\{(\w+)\}/g, (slot, key: string) => names[key] ?? slot);
}

/**
 * Asks before an action that takes something away. Shown by
 * `AdminConfirmAction.vue`; the action runs once, after the answer.
 */
export function useConfirmAction() {
  const request = shallowRef<ConfirmRequest | null>(null);
  // Apart from the request, so the words stay while the dialog fades out.
  const open = ref(false);

  function ask(next: ConfirmRequest) {
    request.value = next;
    open.value = true;
  }

  function confirm() {
    if (!open.value) return;
    open.value = false;
    request.value?.action();
  }

  return { ask, confirm, open, request: computed(() => request.value) };
}

export type ConfirmAction = ReturnType<typeof useConfirmAction>;
