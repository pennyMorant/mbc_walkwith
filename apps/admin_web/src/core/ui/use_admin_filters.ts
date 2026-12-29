import { computed, getCurrentScope, onScopeDispose, ref, watch, type Ref } from "vue";

export const adminFilterSearchDelayMs = 300;

export type AdminFilterOptions<Form extends object, Snapshot> = {
  /** The reactive form the filter controls edit. */
  form: Form;
  /** A new form with every filter at its default ("all"). */
  defaults: () => Form;
  /** The normalized query values the list request uses. */
  snapshot: (form: Form) => Snapshot;
  /** Whether two snapshots ask the backend for the same list. */
  same?: (current: Snapshot, next: Snapshot) => boolean;
  /** The search field beside the filters; applies after typing pauses. */
  searchKeys?: ReadonlyArray<keyof Form>;
  /** Other free-text filters (a speaker, a verse); they also apply after
   * typing pauses, and count as set filters like a select. */
  textKeys?: ReadonlyArray<keyof Form>;
  delayMs?: number;
};

/** What the shared filter bar reads and does. */
export type AdminFilterBarState = Pick<
  AdminFilters<unknown>,
  "activeCount" | "hasActiveFilters" | "clear"
>;

export type AdminFilters<Snapshot> = {
  /** The snapshot the list query uses; replaced only when it changes. */
  applied: Ref<Snapshot>;
  /** Filters set to something other than their default, search excluded. */
  activeCount: Readonly<Ref<number>>;
  /** Whether a search field holds text. */
  searchActive: Readonly<Ref<boolean>>;
  /** Whether any filter or search is set, so "Clear filters" is worth showing. */
  hasActiveFilters: Readonly<Ref<boolean>>;
  /** Apply the current form now, skipping any pending search delay. */
  flush: () => void;
  /** Put every filter back to its default and apply at once. */
  clear: () => void;
};

/**
 * One filter behaviour for every admin list: selects apply when chosen,
 * search applies once typing pauses, and clearing applies at once. The list
 * query keys on `applied`, so the backend request is the same as before, only
 * without an Apply button between the form and the query.
 */
export function useAdminFilters<Form extends object, Snapshot>(
  options: AdminFilterOptions<Form, Snapshot>
): AdminFilters<Snapshot> {
  const { form, defaults, snapshot } = options;
  const same = options.same ?? sameJson;
  const searchKeys = new Set<PropertyKey>(options.searchKeys ?? []);
  const typedKeys = new Set<PropertyKey>([...searchKeys, ...(options.textKeys ?? [])]);
  const delayMs = options.delayMs ?? adminFilterSearchDelayMs;
  // Clearable fields and pickers hand back null when emptied; the snapshot
  // reads such a field as its default instead.
  const current = () => withDefaults(form, defaults);
  const defaultSnapshot = snapshot(defaults()) as Record<string, unknown>;
  // Search fields keep their name in the snapshot (`query` stays `query`).
  const searchSnapshotKeys = new Set([...searchKeys].map(String));
  const applied = ref(snapshot(current())) as Ref<Snapshot>;
  let timer: ReturnType<typeof setTimeout> | null = null;

  function cancelPending() {
    if (timer) clearTimeout(timer);
    timer = null;
  }

  function flush() {
    cancelPending();
    const next = snapshot(current());
    if (!same(applied.value, next)) applied.value = next;
  }

  function clear() {
    Object.assign(form, defaults());
    flush();
  }

  // Runs once per batch of edits, so clearing several fields (or a select
  // that resets another) asks for one list, not one per field.
  watch(
    () => fieldValues(form),
    (next, previous) => {
      const changed = Object.keys(next).filter((key) => next[key] !== previous[key]);
      if (changed.length === 0) return;
      if (changed.some((key) => !typedKeys.has(key))) {
        flush();
        return;
      }
      cancelPending();
      timer = setTimeout(flush, delayMs);
    }
  );

  if (getCurrentScope()) onScopeDispose(cancelPending);

  const changedKeys = computed(() => {
    const values = snapshot(current()) as Record<string, unknown>;
    return Object.keys(values).filter(
      (key) => JSON.stringify(values[key]) !== JSON.stringify(defaultSnapshot[key])
    );
  });
  const activeCount = computed(
    () => changedKeys.value.filter((key) => !searchSnapshotKeys.has(key)).length
  );
  const searchActive = computed(() =>
    changedKeys.value.some((key) => searchSnapshotKeys.has(key))
  );
  const hasActiveFilters = computed(() => changedKeys.value.length > 0);

  return { applied, activeCount, searchActive, hasActiveFilters, flush, clear };
}

function withDefaults<Form extends object>(form: Form, defaults: () => Form): Form {
  const fallback = defaults() as Record<string, unknown>;
  return Object.fromEntries(
    Object.entries(form).map(([key, value]) => [key, value ?? fallback[key]])
  ) as Form;
}

function fieldValues(form: object): Record<string, string> {
  return Object.fromEntries(
    Object.entries(form).map(([key, value]) => [key, JSON.stringify(value) ?? ""])
  );
}

function sameJson(current: unknown, next: unknown) {
  return JSON.stringify(current) === JSON.stringify(next);
}
