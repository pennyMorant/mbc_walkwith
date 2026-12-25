<script setup lang="ts">
import type { DiscipleshipJourney } from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import type { ListPages } from "@/core/query/use_paged_list_query";
import AdminLoadMore from "@/core/ui/AdminLoadMore.vue";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminRefreshAlert from "@/core/ui/AdminRefreshAlert.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import {
  discipleshipJourneyStatusTone,
  discipleshipLabel
} from "../discipleship_presenters";

defineProps<{
  errorMessage: string;
  fetching: boolean;
  journeys: DiscipleshipJourney[];
  pages: ListPages;
  pending: boolean;
  refreshErrorMessage: string;
  selectedJourneyId: string | null;
}>();

defineEmits<{
  retry: [];
  select: [journey: DiscipleshipJourney];
}>();

const { t } = useI18n();
</script>

<!-- The journey list; the page sets it under the filters in the catalog panel. -->
<template>
  <div>
    <AdminRefreshAlert
      class="ma-4"
      :message="refreshErrorMessage"
      :retry-label="t('common.refresh')"
      @retry="$emit('retry')"
    />
    <AdminDataState
      :pending="pending"
      :error-message="errorMessage"
      :empty="journeys.length === 0"
      :empty-title="t('No discipleship journeys match the current filters.')"
      empty-icon="mdi-map-marker-path"
      :retry-label="t('common.refresh')"
      @retry="$emit('retry')"
    >
      <v-progress-linear v-if="fetching" color="primary" indeterminate />
      <v-list class="journey-catalog py-0" lines="two">
        <v-list-item
          v-for="journey in journeys"
          :key="journey.id"
          class="journey-catalog__item"
          rounded="0"
          :active="selectedJourneyId === journey.id"
          @click="$emit('select', journey)"
        >
          <v-list-item-title class="font-weight-medium">{{ journey.title }}</v-list-item-title>
          <v-list-item-subtitle>
            {{ journey.description || t("common.notSet") }}
          </v-list-item-subtitle>
          <template #append>
            <AdminStatusBadge
              :label="discipleshipLabel(t, 'journeyStatus', journey.status)"
              :tone="discipleshipJourneyStatusTone(journey.status)"
            />
          </template>
        </v-list-item>
      </v-list>
      <AdminLoadMore :pages="pages" />
    </AdminDataState>
  </div>
</template>

<style scoped>
/* Rows sit edge to edge with a hairline between them, text on the filter bar's edge. */
.journey-catalog__item + .journey-catalog__item {
  border-top: 1px solid var(--mbc-line);
}
</style>
