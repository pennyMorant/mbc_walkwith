<script setup lang="ts">
import type { DiscipleshipJourneyFilterForm } from "../discipleship_workspace_models";

import { useI18n } from "@/core/i18n/i18n";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";

const filters = defineModel<DiscipleshipJourneyFilterForm>({ required: true });
defineProps<{ statusItems: unknown[]; filterState: AdminFilterBarState }>();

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
            hide-details
            variant="outlined"
          />
        </template>
        <v-select
          v-model="filters.status"
          class="admin-filter-control"
          :items="statusItems"
          :label="t('Status')"
          density="compact"
          hide-details
          variant="outlined"
        />
      </AdminFilterBar>
    </v-card-text>
  </v-card>
</template>
