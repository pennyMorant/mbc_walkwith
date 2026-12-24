<script setup lang="ts">
import type { AdminPrayerRequest } from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminShownCount from "@/core/ui/AdminShownCount.vue";
import AdminMobileRecord from "@/core/ui/AdminMobileRecord.vue";
import AdminRefreshAlert from "@/core/ui/AdminRefreshAlert.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import AdminTableActionRow from "@/core/ui/AdminTableActionRow.vue";

import {
  formatPrayerDateTime,
  prayerStatusColor,
  prayerStatusItems,
  prayerStatusLabel,
  prayerVisibilityColor,
  prayerVisibilityItems,
  prayerVisibilityLabel
} from "../prayer_presenters";
import type { AdminNameOption } from "@/core/query/use_admin_name_options";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";
import type { PrayerListFilterForm } from "../prayer_workspace_models";

const filters = defineModel<PrayerListFilterForm>("filters", {
  required: true
});
defineProps<{
  requests: AdminPrayerRequest[];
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
  <v-card class="mt-6" variant="outlined">
    <AdminFilterBar class="pa-5" :state="filterState">
      <template #search>
        <v-text-field
          v-model="filters.query"
          :label="t('Search')"
          prepend-inner-icon="mdi-magnify"
          density="compact"
          variant="outlined"
          hide-details
        />
      </template>
      <v-select
        v-model="filters.status"
        class="admin-filter-control"
        :label="t('Status')"
        :items="prayerStatusItems(t, t('common.all'))"
        density="compact"
        variant="outlined"
        hide-details
      />
      <v-select
        v-model="filters.visibility"
        class="admin-filter-control"
        :label="t('Visibility')"
        :items="prayerVisibilityItems(t, t('common.all'))"
        density="compact"
        variant="outlined"
        hide-details
      />
      <v-autocomplete
        v-if="canPickGroup"
        v-model="filters.groupId"
        class="admin-filter-control"
        :label="t('Group')"
        :items="[{ title: t('filters.allGroups'), value: '' }, ...groupOptions]"
        :no-data-text="t('filters.noMatches')"
        density="compact"
        variant="outlined"
        hide-details
      />
      <template #meta>
        <AdminShownCount :count="requests.length" />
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
      :empty-title="t('No prayer requests match the current filters.')"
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
              <div class="font-weight-bold">{{ request.title }}</div>
              <div class="text-caption text-medium-emphasis text-truncate">
                {{ request.body }}
              </div>
            </td>
            <td>
              <v-chip size="small" :color="prayerStatusColor(request.status)">
                {{ prayerStatusLabel(t, request.status) }}
              </v-chip>
            </td>
            <td>
              <v-chip
                size="small"
                variant="tonal"
                :color="prayerVisibilityColor(request.visibility)"
              >
                {{ prayerVisibilityLabel(t, request.visibility) }}
              </v-chip>
            </td>
            <td>{{ request.submitterName || t("Anonymous") }}</td>
            <td>{{ formatPrayerDateTime(request.updatedAt, locale) }}</td>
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
          <strong>{{ request.title }}</strong>
          <span>{{ request.submitterName || t("Anonymous") }}</span>
          <span>{{ formatPrayerDateTime(request.updatedAt, locale) }}</span>
          <template #trailing>
            <div class="d-flex flex-column align-end ga-1">
              <v-chip size="small" :color="prayerStatusColor(request.status)">
                {{ prayerStatusLabel(t, request.status) }}
              </v-chip>
              <v-chip
                size="small"
                variant="tonal"
                :color="prayerVisibilityColor(request.visibility)"
              >
                {{ prayerVisibilityLabel(t, request.visibility) }}
              </v-chip>
            </div>
          </template>
        </AdminMobileRecord>
      </div>
        </template>
      </AdminResponsiveTable>
    </AdminDataState>
  </v-card>
</template>
