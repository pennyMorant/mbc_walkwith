<script setup lang="ts">
import { useI18n } from "@/core/i18n/i18n";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminShownCount from "@/core/ui/AdminShownCount.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";

import type { SettingsFilterForm } from "../settings_workspace_models";

defineProps<{
  filters: SettingsFilterForm;
  filterState: AdminFilterBarState;
  categoryFilterItems: Array<{ title: string; value: string }>;
  shownCount: number;
}>();

const { t } = useI18n();
</script>

<template>
  <v-card class="mt-6 pa-4 pa-sm-5">
    <AdminFilterBar :state="filterState">
      <template #search>
        <v-text-field
          v-model="filters.query"
          :label="t('common.search')"
          prepend-inner-icon="mdi-magnify"
          density="compact"
          variant="outlined"
          hide-details
          clearable
        />
      </template>
      <v-select
        v-model="filters.category"
        class="admin-filter-control"
        :label="t('settings.category')"
        :items="categoryFilterItems"
        density="compact"
        variant="outlined"
        hide-details
      />
      <template #meta>
        <AdminShownCount :count="shownCount" />
      </template>
    </AdminFilterBar>
  </v-card>
</template>
