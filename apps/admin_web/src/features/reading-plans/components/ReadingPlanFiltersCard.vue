<script setup lang="ts">
import type { ReadingPlanStatus, ReadingPlanVisibility } from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";

type ReadingPlanFilters = {
  query: string;
  status: ReadingPlanStatus | "";
  visibility: ReadingPlanVisibility | "";
  locale: string;
};

const filters = defineModel<ReadingPlanFilters>({ required: true });
defineProps<{
  statusItems: unknown[];
  visibilityItems: unknown[];
  localeItems: Array<{ title: string; value: string }>;
  filterState: AdminFilterBarState;
}>();
const { t } = useI18n();
</script>

<template>
  <!-- The plan list's filter bar; the page puts it at the top of the list card. -->
  <AdminFilterBar :state="filterState">
    <template #search>
      <v-text-field
        v-model="filters.query"
        :placeholder="t('Search')"
        :aria-label="t('Search')"
        prepend-inner-icon="mdi-magnify"
        density="compact"
        variant="outlined"
        hide-details
      />
    </template>
    <AdminFilterSelect
      v-model="filters.status"
      :label="t('Status')"
      :items="statusItems"
    />
    <AdminFilterSelect
      v-model="filters.visibility"
      :label="t('Visibility')"
      :items="visibilityItems"
    />
    <AdminFilterSelect
      v-model="filters.locale"
      :label="t('Locale')"
      :items="[{ title: t('common.all'), value: '' }, ...localeItems]"
    />
  </AdminFilterBar>
</template>
