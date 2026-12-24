<script setup lang="ts">
import type { NewcomerStatus } from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminShownCount from "@/core/ui/AdminShownCount.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";

defineProps<{
  filterState: AdminFilterBarState;
  statusItems: Array<{ title: string; value: string }>;
  shownCount: number;
}>();

const query = defineModel<string>("query", { required: true });
const status = defineModel<NewcomerStatus | "">("status", {
  required: true
});
const { t } = useI18n();
</script>

<template>
  <v-card variant="outlined">
    <AdminFilterBar class="pa-5" :state="filterState">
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
      <template #meta>
        <AdminShownCount :count="shownCount" />
      </template>
    </AdminFilterBar>
  </v-card>
</template>
