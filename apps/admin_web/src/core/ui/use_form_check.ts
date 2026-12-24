import { computed, ref, type ComputedRef } from "vue";

/** The messages a form shows under each field: empty until Save is pressed. */
export type FormErrors<Field extends string> = Record<Field, string[]>;

/**
 * Checks a form when Save is pressed, not before (docs/web_design_system.md
 * §8): the button stays enabled, and pressing it on an unready form shows
 * what is missing under each field instead of saving.
 *
 * `problems` is the form's one rule list, kept in its controller: each field
 * maps to its message, or null when it is fine. A save calls `check()` first
 * and stops when it returns false. Messages appear only after a press,
 * follow the fields as they are corrected, and clear on `reset()` when the
 * form is opened afresh or after a save.
 */
export function useFormCheck<Field extends string>(
  problems: () => Record<Field, string | null>
): {
  ready: ComputedRef<boolean>;
  errors: ComputedRef<FormErrors<Field>>;
  check: () => boolean;
  reset: () => void;
} {
  const pressed = ref(false);
  const current = computed(problems);
  const ready = computed(() =>
    Object.values<string | null>(current.value).every((message) => !message)
  );
  const errors = computed(() => {
    const shown = {} as FormErrors<Field>;
    for (const field of Object.keys(current.value) as Field[]) {
      const message = current.value[field];
      shown[field] = pressed.value && message ? [message] : [];
    }
    return shown;
  });

  function check(): boolean {
    pressed.value = !ready.value;
    return ready.value;
  }

  function reset() {
    pressed.value = false;
  }

  return { ready, errors, check, reset };
}
