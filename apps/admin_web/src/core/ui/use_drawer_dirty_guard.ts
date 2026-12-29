import { computed, reactive, shallowRef, type Ref } from "vue";
import {
  onBeforeRouteLeave,
  onBeforeRouteUpdate,
  type RouteLocationNormalized
} from "vue-router";

export type DrawerDirtyGuardOptions<Name extends string> = {
  /** Whether the editor is open; without it the editor is always on the page. */
  drawer?: Ref<boolean>;
  /** The forms saved on their own, each read as the values an admin edits. */
  forms: Record<Name, () => unknown>;
};

/** A form's values as a save sent them. */
export type SentFormValues = Record<string, unknown>;

export type DrawerDirtyGuard = ReturnType<typeof useDrawerDirtyGuard>;

/**
 * Asks before unsaved edits are lost. Every form has its own clean state, so
 * saving one never hides edits in another: call `markClean(name)` where a
 * form is filled or its save succeeded. Bind the editor to `drawer`, and run
 * what replaces the record through `requestLeave`; leaving the route (a link,
 * the back button, a deep link to another record) asks by itself.
 */
export function useDrawerDirtyGuard<Name extends string>(
  options: DrawerDirtyGuardOptions<Name>
) {
  const names = Object.keys(options.forms) as Name[];
  const baselines = reactive(new Map<string, string>());
  const waiting = shallowRef<{
    names: Name[];
    go: () => void;
    stay?: () => void;
  } | null>(null);
  names.forEach(markFormClean);

  const isDirty = computed(() => names.some(isFormDirty));
  const confirmOpen = computed({
    get: () => waiting.value !== null,
    set: (open: boolean) => {
      if (!open) keepEditing();
    }
  });
  const drawer = computed({
    get: () => options.drawer?.value ?? true,
    set: (open: boolean) => {
      if (!options.drawer) return;
      if (open) options.drawer.value = true;
      else requestLeave(() => (options.drawer!.value = false));
    }
  });

  function snapshot(name: Name) {
    return JSON.stringify(options.forms[name](), editedValue) ?? "";
  }

  function markFormClean(name: Name) {
    baselines.set(name, snapshot(name));
  }

  /** The named form, or every form, now holds nothing unsaved. */
  function markClean(name?: Name) {
    if (name) markFormClean(name);
    else names.forEach(markFormClean);
  }

  /** What a form holds now, for the save about to send it. */
  function values(name: Name) {
    return copy(options.forms[name]()) as SentFormValues;
  }

  /**
   * Fills a form with newer server values after a command that did not save
   * it, keeping the fields edited since it was last clean. The form's entry
   * in `forms` must be the form object itself.
   *
   * After a save, `sent` holds the values it sent (`values(name)` when it was
   * sent): a field that still holds them takes the saved one. The record may
   * have been closed and opened again while the save ran; fields edited since
   * are kept either way.
   */
  function refill(
    name: Name,
    fill: () => void,
    sent: SentFormValues = {}
  ) {
    const form = options.forms[name]() as Record<string, unknown>;
    const before = JSON.parse(baselines.get(name)!) as Record<string, unknown>;
    const edited = Object.entries(form)
      .filter(([key, value]) => {
        const now = fieldText(value);
        return (
          key in before &&
          now !== fieldText(before[key]) &&
          !(key in sent && now === fieldText(sent[key]))
        );
      })
      .map(([key, value]) => [key, copy(value)] as const);
    fill();
    markFormClean(name);
    Object.assign(form, Object.fromEntries(edited));
  }

  function isFormDirty(name: Name) {
    return (
      (options.drawer?.value ?? true) && snapshot(name) !== baselines.get(name)
    );
  }

  /** Runs `action`, which replaces the named forms (all by default), after asking if they hold edits. */
  function requestLeave(action: () => void, replaced: Name[] = names) {
    if (!replaced.some(isFormDirty)) {
      action();
      return;
    }
    keepEditing();
    waiting.value = { names: replaced, go: action };
  }

  function confirmDiscard() {
    const leaving = waiting.value;
    waiting.value = null;
    leaving?.names.forEach(markFormClean);
    leaving?.go();
  }

  function keepEditing() {
    const staying = waiting.value;
    waiting.value = null;
    staying?.stay?.();
  }

  // An ended session goes to sign-in at once; nothing could be saved.
  function beforeRouteChange(to: RouteLocationNormalized) {
    if (!isDirty.value || to.name === "login") return true;
    keepEditing();
    return new Promise<boolean>((resolve) => {
      waiting.value = {
        names,
        go: () => resolve(true),
        stay: () => resolve(false)
      };
    });
  }
  onBeforeRouteLeave(beforeRouteChange);
  onBeforeRouteUpdate(beforeRouteChange);

  return {
    confirmDiscard,
    confirmOpen,
    drawer,
    isDirty,
    isFormDirty,
    markClean,
    refill,
    requestLeave,
    values
  };
}

function fieldText(value: unknown) {
  return JSON.stringify([value], editedValue);
}

function copy(value: unknown) {
  return value === undefined ? value : JSON.parse(JSON.stringify(value));
}

/** An emptied field reads as never filled, and a submission id is no edit. */
function editedValue(key: string, value: unknown) {
  if (key === "clientRequestId") return undefined;
  return value === undefined || value === "" ? null : value;
}
