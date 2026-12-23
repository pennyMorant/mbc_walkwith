<script setup lang="ts">
import { computed } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import {
  type AdminThemePreference,
  useAdminTheme
} from "@/core/theme/use_admin_theme";

const { t } = useI18n();
const { preference, resolvedMode, setPreference } = useAdminTheme();

const themeOptions: Array<{
  icon: string;
  titleKey: string;
  value: AdminThemePreference;
}> = [
  { value: "light", titleKey: "theme.light", icon: "mdi-weather-sunny" },
  { value: "dark", titleKey: "theme.dark", icon: "mdi-weather-night" },
  { value: "system", titleKey: "theme.system", icon: "mdi-theme-light-dark" }
];

const buttonIcon = computed(() => {
  if (preference.value === "system") {
    return "mdi-theme-light-dark";
  }
  return resolvedMode.value === "dark" ? "mdi-weather-night" : "mdi-weather-sunny";
});
</script>

<template>
  <v-menu location="bottom end">
    <template #activator="{ props }">
      <v-btn
        v-bind="props"
        :icon="buttonIcon"
        variant="text"
        :aria-label="t('theme.toggle')"
        :title="t('theme.toggle')"
      />
    </template>
    <v-list density="compact" min-width="156">
      <v-list-item
        v-for="option in themeOptions"
        :key="option.value"
        :prepend-icon="option.icon"
        :title="t(option.titleKey)"
        :active="preference === option.value"
        color="primary"
        @click="setPreference(option.value)"
      />
    </v-list>
  </v-menu>
</template>
