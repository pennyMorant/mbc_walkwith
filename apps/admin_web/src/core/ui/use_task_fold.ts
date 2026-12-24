import { ref, watch } from "vue";

/**
 * A maintenance list (audio cleanup, media cleanup) stays folded to its
 * heading while nothing needs a person. It opens by itself when something
 * does, or when asked, and then stays open: retrying the last failed task
 * must not fold the list under the pointer.
 */
export function useTaskFold(needsAttention: () => boolean) {
  const open = ref(false);
  watch(
    needsAttention,
    (needed) => {
      if (needed) open.value = true;
    },
    { immediate: true }
  );
  return open;
}
