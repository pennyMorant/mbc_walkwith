<script setup lang="ts">
import type { Sermon } from "@mbc/api-contracts";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import { formatAdminCalendarDate } from "@/core/i18n/date_time";
import { useI18n } from "@/core/i18n/i18n";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterText from "@/core/ui/AdminFilterText.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";
import AdminMobileRecord from "@/core/ui/AdminMobileRecord.vue";
import AdminRefreshAlert from "@/core/ui/AdminRefreshAlert.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import AdminSection from "@/core/ui/AdminSection.vue";
import AdminShownCount from "@/core/ui/AdminShownCount.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import AdminTableActionRow from "@/core/ui/AdminTableActionRow.vue";
import { emptyListText } from "@/core/ui/empty_list_text";
import {
  sermonAudioLine,
  sermonAudioStatusTone,
  sermonLabel,
  sermonStatusFilterItems,
  sermonStatusTone,
  sermonTopicFilterItems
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
  retry: [];
}>();

const { locale, t } = useI18n();

function sermonDate(value: string) {
  return formatAdminCalendarDate(value, locale.value);
}
</script>

<template>
  <AdminSection
    :title="t('sermonPage.library.title')"
    :description="t('sermonPage.library.subtitle')"
  >
    <v-card>
      <AdminFilterBar class="pa-4" :state="filterState">
        <template #search>
          <v-text-field
            v-model="filters.query"
            :placeholder="t('sermonField.search')"
            :aria-label="t('sermonField.search')"
            prepend-inner-icon="mdi-magnify"
            density="compact"
            variant="outlined"
            hide-details
          />
        </template>
        <AdminFilterSelect
          v-model="filters.status"
          :label="t('sermonField.status')"
          :items="sermonStatusFilterItems(t)"
        />
        <AdminFilterText
          v-model="filters.speaker"
          :label="t('sermonField.speaker')"
        />
        <AdminFilterText
          v-model="filters.series"
          :label="t('sermonField.series')"
        />
        <!-- Topics are picked by name from the topics sermons already use. -->
        <AdminFilterSelect
          v-model="filters.topic"
          picker
          :label="t('sermonField.topic')"
          :items="sermonTopicFilterItems(t, topicOptions)"
          :loading="topicsLoading"
          :no-data-text="t('filters.noMatches')"
        />
        <template #meta>
          <AdminShownCount :count="sermons.length" :more="hasMore" />
        </template>
      </AdminFilterBar>
      <v-divider />

      <AdminRefreshAlert
        class="ma-4 mb-0"
        :message="sermons.length > 0 && error ? formatApiErrorMessage(error, t) : ''"
        :retry-label="t('common.refresh')"
        @retry="emit('retry')"
      />
      <AdminDataState
        :pending="pending"
        :error-message="sermons.length === 0 && error ? formatApiErrorMessage(error, t) : ''"
        :empty="sermons.length === 0"
        :empty-title="emptyListText(t, filterState, 'sermons.noResults', 'empty.sermons')"
        empty-icon="mdi-microphone-off"
        :retry-label="t('common.refresh')"
        @retry="emit('retry')"
      >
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
                <div class="font-weight-medium">{{ sermon.title }}</div>
                <div class="text-caption text-medium-emphasis">
                  {{ sermon.primaryReference || t("sermonPage.library.noScripture") }}
                </div>
              </td>
              <td>{{ sermon.speaker }}</td>
              <td class="text-no-wrap">{{ sermonDate(sermon.sermonDate) }}</td>
              <td>
                <AdminStatusBadge
                  :label="sermonLabel(t, 'audio', sermon.audio.status)"
                  :tone="sermonAudioStatusTone(sermon.audio.status)"
                />
              </td>
              <td>
                <AdminStatusBadge
                  :label="sermonLabel(t, 'status', sermon.status)"
                  :tone="sermonStatusTone(sermon.status)"
                />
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
              <div>
                <AdminStatusBadge
                  :label="sermonLabel(t, 'status', sermon.status)"
                  :tone="sermonStatusTone(sermon.status)"
                />
              </div>
            </template>
          </AdminMobileRecord>
        </div>
          </template>
        </AdminResponsiveTable>
      </AdminDataState>

      <div v-if="hasMore" class="pa-4 d-flex justify-center">
        <v-btn variant="outlined" :loading="fetching" @click="emit('loadMore')">
          {{ t("sermonPage.library.loadMore") }}
        </v-btn>
      </div>
    </v-card>
  </AdminSection>
</template>
