<script setup lang="ts">
import type {
  SermonDiscussionAudienceType,
  SermonDiscussionGuideStatus
} from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import type { AdminNameOption } from "@/core/query/use_admin_name_options";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";

type GuideFilters = {
  query: string;
  sermonId: string;
  status: SermonDiscussionGuideStatus | "";
  audienceType: SermonDiscussionAudienceType | "";
};

const filters = defineModel<GuideFilters>({ required: true });
defineProps<{
  statusItems: unknown[];
  audienceItems: unknown[];
  sermonOptions: AdminNameOption[];
  canPickSermon: boolean;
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
            hide-details
            variant="outlined"
          />
        </template>
        <v-autocomplete
          v-if="canPickSermon"
          v-model="filters.sermonId"
          class="admin-filter-control"
          :items="[{ title: t('common.all'), value: '' }, ...sermonOptions]"
          :label="t('Sermon')"
          :no-data-text="t('filters.noMatches')"
          density="compact"
          hide-details
          variant="outlined"
        />
        <v-select
          v-model="filters.status"
          class="admin-filter-control"
          :items="statusItems"
          :label="t('Status')"
          density="compact"
          hide-details
          variant="outlined"
        />
        <v-select
          v-model="filters.audienceType"
          class="admin-filter-control"
          :items="audienceItems"
          :label="t('Audience')"
          density="compact"
          hide-details
          variant="outlined"
        />
      </AdminFilterBar>
    </v-card-text>
  </v-card>
</template>
