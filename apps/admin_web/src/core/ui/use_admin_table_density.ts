import { computed, ref } from "vue";

export type AdminTableDensity = "comfortable" | "compact";

const STORAGE_KEY = "mbc_admin_table_density";
const densityState = ref<AdminTableDensity>(readStoredDensity());
let initialized = false;

function readStoredDensity(): AdminTableDensity {
  try {
    return localStorage.getItem(STORAGE_KEY) === "compact" ? "compact" : "comfortable";
  } catch {
    return "comfortable";
  }
}

function applyDensityAttribute(mode: AdminTableDensity) {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.tableDensity = mode;
}

export function initAdminTableDensity() {
  if (initialized) return;
  initialized = true;
  applyDensityAttribute(densityState.value);
}

export function useAdminTableDensity() {
  initAdminTableDensity();

  const isCompact = computed(() => densityState.value === "compact");

  function setDensity(mode: AdminTableDensity) {
    densityState.value = mode;
    applyDensityAttribute(mode);
    try {
      localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // Ignore storage failures in restricted contexts.
    }
  }

  function toggleDensity() {
    setDensity(densityState.value === "compact" ? "comfortable" : "compact");
  }

  return {
    density: densityState,
    isCompact,
    setDensity,
    toggleDensity
  };
}
