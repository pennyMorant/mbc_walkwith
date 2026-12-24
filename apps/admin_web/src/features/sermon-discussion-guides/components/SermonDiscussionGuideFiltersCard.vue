<script setup lang="ts">
import type {
  SermonDiscussionAudienceType,
  SermonDiscussionGuideStatus
} from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import type { AdminNameOption } from "@/core/query/use_admin_name_options";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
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
  <!-- The list's filter bar; the page puts it on top of the guide list. -->
  <AdminFilterBar :state="filterState">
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
    <AdminFilterSelect
      v-if="canPickSermon"
      v-model="filters.sermonId"
      picker
      :items="[{ title: t('common.all'), value: '' }, ...sermonOptions]"
      :label="t('Sermon')"
      :no-data-text="t('filters.noMatches')"
    />
    <AdminFilterSelect
      v-model="filters.status"
      :items="statusItems"
      :label="t('Status')"
    />
    <AdminFilterSelect
      v-model="filters.audienceType"
      :items="audienceItems"
      :label="t('Audience')"
    />
  </AdminFilterBar>
</template>
