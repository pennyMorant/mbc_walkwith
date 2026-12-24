import { setThemeColor, webPalette } from "@mbc/ui-tokens";
import { computed, ref, watchEffect } from "vue";
import { useTheme } from "vuetify";

export type AdminThemePreference = "light" | "dark" | "system";

const storageKey = "mbc_admin_theme";

function readPreference(): AdminThemePreference {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved === "light" || saved === "dark" || saved === "system") {
      return saved;
    }
  } catch {
    // Ignore storage failures in restricted contexts.
  }
  return "system";
}

function readSystemDark(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

const preference = ref<AdminThemePreference>(readPreference());
const systemPrefersDark = ref<boolean>(readSystemDark());

if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const onChange = (event: MediaQueryListEvent) => {
    systemPrefersDark.value = event.matches;
  };
  media.addEventListener("change", onChange);
}

export function useAdminTheme() {
  const vuetifyTheme = useTheme();

  const resolvedMode = computed<"light" | "dark">(() => {
    if (preference.value === "system") {
      return systemPrefersDark.value ? "dark" : "light";
    }
    return preference.value;
  });

  const themeName = computed(() =>
    resolvedMode.value === "dark" ? "walkWithDark" : "walkWithLight"
  );

  watchEffect(() => {
    vuetifyTheme.global.name.value = themeName.value;
    if (typeof document !== "undefined") {
      document.documentElement.dataset.theme = resolvedMode.value;
      document.documentElement.style.colorScheme = resolvedMode.value;
      setThemeColor(webPalette[resolvedMode.value].background);
    }
  });

  function setPreference(next: AdminThemePreference) {
    preference.value = next;
    try {
      localStorage.setItem(storageKey, next);
    } catch {
      // Ignore storage failures in restricted contexts.
    }
  }

  return {
    preference,
    resolvedMode,
    setPreference
  };
}
