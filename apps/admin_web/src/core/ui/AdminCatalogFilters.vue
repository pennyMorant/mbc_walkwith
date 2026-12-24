<script setup lang="ts">
import { useI18n } from "@/core/i18n/i18n";

import AdminFilterBar from "./AdminFilterBar.vue";
import type { AdminFilterBarState } from "./use_admin_filters";

defineProps<{
  statusItems: Array<{ title: string; value: string }>;
  visibilityItems: Array<{ title: string; value: string }>;
  filterState: AdminFilterBarState;
}>();

const query = defineModel<string>("query", { required: true });
const status = defineModel<string>("status", { required: true });
const visibility = defineModel<string>("visibility", { required: true });
const { t } = useI18n();
</script>

<template>
  <v-card class="admin-catalog-filters mt-5" variant="outlined">
    <v-card-text class="pa-4">
      <AdminFilterBar :state="filterState">
        <template #search>
          <v-text-field
            v-model="query"
            :label="t('Search')"
            prepend-inner-icon="mdi-magnify"
            density="compact"
            variant="outlined"
            hide-details
          />
        </template>
        <v-select
          v-model="status"
          class="admin-filter-control"
          :label="t('Status')"
          :items="statusItems"
          density="compact"
          variant="outlined"
          hide-details
        />
        <v-select
          v-model="visibility"
          class="admin-filter-control"
          :label="t('Visibility')"
          :items="visibilityItems"
          density="compact"
          variant="outlined"
          hide-details
        />
      </AdminFilterBar>
    </v-card-text>
  </v-card>
</template>
