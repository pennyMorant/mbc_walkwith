<script setup lang="ts">
import { useI18n } from "@/core/i18n/i18n";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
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
  <!-- The results below are a grid of cards, so the filter bar stands on the
       page rather than in a card of its own. -->
  <AdminFilterBar class="settings-filters" :state="filterState">
    <template #search>
      <v-text-field
        v-model="filters.query"
        :placeholder="t('common.search')"
        :aria-label="t('common.search')"
        prepend-inner-icon="mdi-magnify"
        density="compact"
        variant="outlined"
        hide-details
        clearable
      />
    </template>
    <AdminFilterSelect
      v-model="filters.category"
      :label="t('settings.category')"
      :items="categoryFilterItems"
    />
    <template #meta>
      <AdminShownCount :count="shownCount" />
    </template>
  </AdminFilterBar>
</template>

<style scoped>
.settings-filters {
  margin: var(--mbc-space-2xl) 0 var(--mbc-space-lg);
}
</style>
