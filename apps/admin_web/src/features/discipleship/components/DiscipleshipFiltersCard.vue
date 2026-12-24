<script setup lang="ts">
import type { DiscipleshipJourneyFilterForm } from "../discipleship_workspace_models";

import { useI18n } from "@/core/i18n/i18n";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";

const filters = defineModel<DiscipleshipJourneyFilterForm>({ required: true });
defineProps<{ statusItems: unknown[]; filterState: AdminFilterBarState }>();

const { t } = useI18n();
</script>

<!-- The journey list's filter row; the page sets it at the top of the catalog panel. -->
<template>
  <AdminFilterBar class="pa-4" :state="filterState">
    <template #search>
      <v-text-field
        v-model="filters.query"
        :placeholder="t('Search')"
        :aria-label="t('Search')"
        prepend-inner-icon="mdi-magnify"
        density="compact"
        hide-details
        variant="outlined"
      />
    </template>
    <AdminFilterSelect v-model="filters.status" :items="statusItems" :label="t('Status')" />
  </AdminFilterBar>
</template>
