<script setup lang="ts">
import type { NewcomerStatus } from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
import AdminShownCount from "@/core/ui/AdminShownCount.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";

defineProps<{
  filterState: AdminFilterBarState;
  statusItems: Array<{ title: string; value: string }>;
  shownCount: number;
  hasMore: boolean;
}>();

const query = defineModel<string>("query", { required: true });
const status = defineModel<NewcomerStatus | "">("status", {
  required: true
});
const { t } = useI18n();
</script>

<template>
  <AdminFilterBar class="pa-4" :state="filterState">
    <template #search>
      <v-text-field
        v-model="query"
        :placeholder="t('Search')"
        :aria-label="t('Search')"
        prepend-inner-icon="mdi-magnify"
        density="compact"
        variant="outlined"
        hide-details
      />
    </template>
    <AdminFilterSelect v-model="status" :label="t('Status')" :items="statusItems" />
    <template #meta>
      <AdminShownCount :count="shownCount" :more="hasMore" />
    </template>
  </AdminFilterBar>
</template>
