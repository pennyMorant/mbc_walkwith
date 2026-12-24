<script setup lang="ts">
import { computed, ref } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import { usePageHeaderVisibility } from "@/core/ui/use_page_header_visibility";

defineProps<{ fetching: boolean; canCreate: boolean }>();
defineEmits<{ refresh: []; create: [] }>();

const { locale, t } = useI18n();
const titleElement = ref<HTMLElement | null>(null);
usePageHeaderVisibility(titleElement);
const greetingKey = computed(() => {
  const hour = new Date().getHours();
  if (hour < 12) return "dashboard.greeting.morning";
  if (hour < 18) return "dashboard.greeting.afternoon";
  return "dashboard.greeting.evening";
});
const currentDate = computed(() =>
  new Intl.DateTimeFormat(locale.value, {
    year: "numeric", month: "long", day: "numeric", weekday: "long"
  }).format(new Date())
);
</script>

<template>
  <header class="dashboard-header d-flex flex-column flex-md-row align-start align-md-center justify-space-between ga-4">
    <div>
      <h1 ref="titleElement" class="dashboard-header__title">{{ t(greetingKey) }}</h1>
      <div class="text-medium-emphasis mt-1">{{ currentDate }}</div>
    </div>
    <div class="d-flex align-center ga-2">
      <v-btn v-if="canCreate" color="primary" prepend-icon="mdi-pencil-outline" @click="$emit('create')">
        {{ t("dashboard.newLifePost") }}
      </v-btn>
      <v-btn icon="mdi-refresh" variant="text" size="small" :loading="fetching" :aria-label="t('common.refresh')" :title="t('common.refresh')" @click="$emit('refresh')" />
    </div>
  </header>
</template>

<style scoped>
.dashboard-header__title {
  margin: 0;
  font-size: var(--mbc-size-title);
  line-height: var(--mbc-leading-title);
  font-weight: var(--mbc-weight-title);
  letter-spacing: -0.01em;
}
</style>
