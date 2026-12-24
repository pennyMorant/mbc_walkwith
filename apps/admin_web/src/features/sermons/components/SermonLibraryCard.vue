<script setup lang="ts">
import type { Sermon } from "@mbc/api-contracts";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import { formatAdminCalendarDate } from "@/core/i18n/date_time";
import { useI18n } from "@/core/i18n/i18n";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";
import AdminMobileRecord from "@/core/ui/AdminMobileRecord.vue";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import AdminShownCount from "@/core/ui/AdminShownCount.vue";
import AdminTableActionRow from "@/core/ui/AdminTableActionRow.vue";
import { sermonStatusColor } from "../sermon_pipeline";
import {
  sermonAudioLine,
  sermonLabel,
  sermonStatusFilterItems
} from "../sermon_presenters";

type SermonLibraryFilters = {
  query: string;
  status: string;
  speaker: string;
  series: string;
  topic: string;
};

defineProps<{
  filters: SermonLibraryFilters;
  sermons: Sermon[];
  pending: boolean;
  fetching: boolean;
  error: unknown;
  hasMore: boolean;
  topicOptions: string[];
  topicsLoading: boolean;
  filterState: AdminFilterBarState;
}>();

const emit = defineEmits<{
  loadMore: [];
  open: [sermon: Sermon];
}>();

const { locale, t } = useI18n();

function sermonDate(value: string) {
  return formatAdminCalendarDate(value, locale.value);
}
</script>

<template>
  <v-card>
    <div class="pa-5">
      <AdminPanelHeader
        :title="t('sermonPage.library.title')"
        :subtitle="t('sermonPage.library.subtitle')"
      >
        <template #actions>
          <AdminShownCount :count="sermons.length" :more="hasMore" />
        </template>
      </AdminPanelHeader>
      <AdminFilterBar class="mt-4" :state="filterState">
        <template #search>
          <v-text-field
            v-model="filters.query"
            :label="t('sermonField.search')"
            prepend-inner-icon="mdi-magnify"
            density="compact"
            variant="outlined"
            hide-details
          />
        </template>
        <v-select
          v-model="filters.status"
          class="admin-filter-control"
          :label="t('sermonField.status')"
          :items="sermonStatusFilterItems(t)"
          density="compact"
          variant="outlined"
          hide-details
        />
        <v-text-field
          v-model="filters.speaker"
          class="admin-filter-control"
          :label="t('sermonField.speaker')"
          density="compact"
          variant="outlined"
          hide-details
        />
        <v-text-field
          v-model="filters.series"
          class="admin-filter-control"
          :label="t('sermonField.series')"
          density="compact"
          variant="outlined"
          hide-details
        />
        <!-- No topic is null, not "": an empty string would show as a
             blank chosen value instead of the "All topics" placeholder. -->
        <v-combobox
          :model-value="filters.topic || null"
          class="admin-filter-control"
          :label="t('sermonField.topic')"
          :placeholder="t('sermonPage.allTopics')"
          persistent-placeholder
          :items="topicOptions"
          :loading="topicsLoading"
          density="compact"
          variant="outlined"
          clearable
          hide-details
          @update:model-value="filters.topic = $event ?? ''"
        />
      </AdminFilterBar>
    </div>
    <v-divider />

    <v-progress-linear v-if="pending" indeterminate color="primary" />

    <v-alert v-else-if="error" type="error" variant="tonal" class="ma-4">
      {{ formatApiErrorMessage(error, t) }}
    </v-alert>

    <v-empty-state
      v-else-if="sermons.length === 0"
      icon="mdi-microphone-off"
      :title="t('sermons.noResults')"
    />

    <template v-else>
      <AdminResponsiveTable>
        <template #desktop>
      <v-table hover>
        <thead>
          <tr>
            <th>{{ t("sermonField.title") }}</th>
            <th>{{ t("sermonField.speaker") }}</th>
            <th>{{ t("sermonField.date") }}</th>
            <th>{{ t("sermonField.audio") }}</th>
            <th>{{ t("sermonField.status") }}</th>
          </tr>
        </thead>
        <tbody>
          <AdminTableActionRow
            v-for="sermon in sermons"
            :key="sermon.id"
            @activate="emit('open', sermon)"
          >
            <td>
              <div class="font-weight-bold">{{ sermon.title }}</div>
              <div class="text-caption text-medium-emphasis">
                {{ sermon.primaryReference || t("sermonPage.library.noScripture") }}
              </div>
            </td>
            <td>{{ sermon.speaker }}</td>
            <td class="text-no-wrap">{{ sermonDate(sermon.sermonDate) }}</td>
            <td>
              <v-chip
                size="small"
                :color="sermon.audio.status === 'ready' ? 'success' : 'grey'"
                variant="tonal"
              >
                {{ sermonLabel(t, "audio", sermon.audio.status) }}
              </v-chip>
            </td>
            <td>
              <v-chip size="small" :color="sermonStatusColor(sermon.status)">
                {{ sermonLabel(t, "status", sermon.status) }}
              </v-chip>
            </td>
          </AdminTableActionRow>
        </tbody>
      </v-table>

        </template>
        <template #mobile>
      <div>
        <AdminMobileRecord
          v-for="sermon in sermons"
          :key="sermon.id"
          @activate="emit('open', sermon)"
        >
          <strong>{{ sermon.title }}</strong>
          <span>{{ sermon.speaker }} · {{ sermonDate(sermon.sermonDate) }}</span>
          <span>{{ sermon.primaryReference || t("sermonPage.library.noScripture") }}</span>
          <span>{{ sermonAudioLine(t, sermon.audio.status) }}</span>
          <template #trailing>
            <v-chip
              size="small"
              :color="sermonStatusColor(sermon.status)"
              variant="tonal"
            >
              {{ sermonLabel(t, "status", sermon.status) }}
            </v-chip>
          </template>
        </AdminMobileRecord>
      </div>
        </template>
      </AdminResponsiveTable>
    </template>

    <div v-if="hasMore" class="pa-4 d-flex justify-center">
      <v-btn variant="tonal" :loading="fetching" @click="emit('loadMore')">
        {{ t("sermonPage.library.loadMore") }}
      </v-btn>
    </div>
  </v-card>
</template>
