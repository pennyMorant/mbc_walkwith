import { computed, ref } from "vue";

export function useDrawerDirtyGuard<T>(source: () => T) {
  const baseline = ref("");
  const confirmOpen = ref(false);
  let pendingClose: (() => void) | null = null;

  function serialize(): string {
    try {
      return JSON.stringify(source());
    } catch {
      return "";
    }
  }

  function markClean() {
    baseline.value = serialize();
    confirmOpen.value = false;
    pendingClose = null;
  }

  const isDirty = computed(() => baseline.value !== "" && serialize() !== baseline.value);

  function requestClose(closeFn: () => void) {
    if (!isDirty.value) {
      closeFn();
      return;
    }
    pendingClose = closeFn;
    confirmOpen.value = true;
  }

  function confirmDiscard() {
    confirmOpen.value = false;
    baseline.value = "";
    const fn = pendingClose;
    pendingClose = null;
    fn?.();
  }

  function cancelDiscard() {
    confirmOpen.value = false;
    pendingClose = null;
  }

  return {
    confirmOpen,
    isDirty,
    markClean,
    requestClose,
    confirmDiscard,
    cancelDiscard
  };
}
