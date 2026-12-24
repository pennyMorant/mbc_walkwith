<script setup lang="ts">
import type { ReadingPlanStatus, ReadingPlanVisibility } from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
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
  <v-card class="mt-5" variant="outlined">
    <v-card-text>
      <AdminFilterBar :state="filterState">
        <template #search>
          <v-text-field
            v-model="filters.query"
            :label="t('Search')"
            prepend-inner-icon="mdi-magnify"
            density="compact"
            variant="outlined"
            hide-details
          />
        </template>
        <v-select
          v-model="filters.status"
          class="admin-filter-control"
          :label="t('Status')"
          :items="statusItems"
          density="compact"
          variant="outlined"
          hide-details
        />
        <v-select
          v-model="filters.visibility"
          class="admin-filter-control"
          :label="t('Visibility')"
          :items="visibilityItems"
          density="compact"
          variant="outlined"
          hide-details
        />
        <v-select
          v-model="filters.locale"
          class="admin-filter-control"
          :label="t('Locale')"
          :items="[{ title: t('common.all'), value: '' }, ...localeItems]"
          density="compact"
          variant="outlined"
          hide-details
        />
      </AdminFilterBar>
    </v-card-text>
  </v-card>
</template>
