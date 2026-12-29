<script setup lang="ts">
import type { AdminPrayerRequest } from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import type { ListPages } from "@/core/query/use_paged_list_query";
import AdminLoadMore from "@/core/ui/AdminLoadMore.vue";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
import AdminShownCount from "@/core/ui/AdminShownCount.vue";
import AdminMobileRecord from "@/core/ui/AdminMobileRecord.vue";
import AdminRefreshAlert from "@/core/ui/AdminRefreshAlert.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import AdminTableActionRow from "@/core/ui/AdminTableActionRow.vue";

import {
  formatPrayerDateTime,
  prayerStatusItems,
  prayerStatusLabel,
  prayerStatusTone,
  prayerVisibilityItems,
  prayerVisibilityLabel,
  prayerVisibilityTone
} from "../prayer_presenters";
import type { AdminNameOption } from "@/core/query/use_admin_name_options";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";
import { emptyListText } from "@/core/ui/empty_list_text";
import type { PrayerListFilterForm } from "../prayer_workspace_models";

const filters = defineModel<PrayerListFilterForm>("filters", {
  required: true
});
defineProps<{
  requests: AdminPrayerRequest[];
  pages: ListPages;
  pending: boolean;
  errorMessage: string;
  refreshErrorMessage: string;
  filterState: AdminFilterBarState;
  /** Group names for the group filter; empty when the account cannot read groups. */
  groupOptions: AdminNameOption[];
  canPickGroup: boolean;
}>();
const emit = defineEmits<{
  open: [request: AdminPrayerRequest];
  retry: [];
}>();
const { locale, t } = useI18n();
</script>

<template>
  <v-card class="mt-4">
    <AdminFilterBar class="pa-4" :state="filterState">
      <template #search>
        <v-text-field
          v-model="filters.query"
          :placeholder="t('Search')"
          :aria-label="t('Search')"
          prepend-inner-icon="mdi-magnify"
          density="compact"
          variant="outlined"
          hide-details
        />
      </template>
      <AdminFilterSelect
        v-model="filters.status"
        :label="t('Status')"
        :items="prayerStatusItems(t, t('common.all'))"
      />
      <AdminFilterSelect
        v-model="filters.visibility"
        :label="t('Visibility')"
        :items="prayerVisibilityItems(t, t('common.all'))"
      />
      <AdminFilterSelect
        v-if="canPickGroup"
        v-model="filters.groupId"
        picker
        :label="t('Group')"
        :items="[{ title: t('filters.allGroups'), value: '' }, ...groupOptions]"
        :no-data-text="t('filters.noMatches')"
      />
      <template #meta>
        <AdminShownCount :count="requests.length" :more="pages.more" />
      </template>
    </AdminFilterBar>

    <v-divider />
    <AdminRefreshAlert
      class="ma-4 mb-0"
      :message="refreshErrorMessage"
      :retry-label="t('common.refresh')"
      @retry="emit('retry')"
    />
    <AdminDataState
      :pending="pending"
      :error-message="errorMessage"
      :empty="requests.length === 0"
      :empty-title="emptyListText(t, filterState, 'No prayer requests match the current filters.', 'empty.prayers')"
      empty-icon="mdi-hands-pray"
      :retry-label="t('common.refresh')"
      @retry="emit('retry')"
    >
      <AdminResponsiveTable>
        <template #desktop>
      <v-table density="comfortable" hover>
        <thead>
          <tr>
            <th>{{ t("Title") }}</th>
            <th>{{ t("Status") }}</th>
            <th>{{ t("Visibility") }}</th>
            <th>{{ t("Submitter") }}</th>
            <th>{{ t("Updated") }}</th>
          </tr>
        </thead>
        <tbody>
          <AdminTableActionRow
            v-for="request in requests"
            :key="request.id"
            @activate="emit('open', request)"
          >
            <td>
              <div class="font-weight-medium">{{ request.title }}</div>
              <div class="text-caption text-medium-emphasis text-truncate">
                {{ request.body }}
              </div>
            </td>
            <td>
              <AdminStatusBadge
                :label="prayerStatusLabel(t, request.status)"
                :tone="prayerStatusTone(request.status)"
              />
            </td>
            <td>
              <AdminStatusBadge
                :label="prayerVisibilityLabel(t, request.visibility)"
                :tone="prayerVisibilityTone(request.visibility)"
              />
            </td>
            <td>{{ request.submitterName || t("Anonymous") }}</td>
            <td class="text-no-wrap">{{ formatPrayerDateTime(request.updatedAt, locale) }}</td>
          </AdminTableActionRow>
        </tbody>
      </v-table>

        </template>
        <template #mobile>
      <div>
        <AdminMobileRecord
          v-for="request in requests"
          :key="request.id"
          @activate="emit('open', request)"
        >
          <strong class="font-weight-medium">{{ request.title }}</strong>
          <span>{{ request.submitterName || t("Anonymous") }}</span>
          <span>{{ formatPrayerDateTime(request.updatedAt, locale) }}</span>
          <template #trailing>
            <div class="d-flex flex-wrap ga-1">
              <AdminStatusBadge
                :label="prayerStatusLabel(t, request.status)"
                :tone="prayerStatusTone(request.status)"
              />
              <AdminStatusBadge
                :label="prayerVisibilityLabel(t, request.visibility)"
                :tone="prayerVisibilityTone(request.visibility)"
              />
            </div>
          </template>
        </AdminMobileRecord>
      </div>
        </template>
      </AdminResponsiveTable>
      <AdminLoadMore :pages="pages" />
    </AdminDataState>
  </v-card>
</template>
