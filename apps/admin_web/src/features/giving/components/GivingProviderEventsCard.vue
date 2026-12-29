<script setup lang="ts">
import type { PaymentProviderEvent } from "@mbc/api-contracts";
import { computed } from "vue";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import { useI18n } from "@/core/i18n/i18n";
import type { ListPages } from "@/core/query/use_paged_list_query";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
import AdminLoadMore from "@/core/ui/AdminLoadMore.vue";
import AdminMobileRecord from "@/core/ui/AdminMobileRecord.vue";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import AdminTableActionRow from "@/core/ui/AdminTableActionRow.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";
import { emptyListText } from "@/core/ui/empty_list_text";

import type { GivingProviderEventFilterForm } from "../giving_workspace_models";
import {
  givingEventStatusTone,
  givingStatusItems,
  type GivingLabelGroup
} from "../giving_presenters";
import GivingRefreshError from "./GivingRefreshError.vue";

defineProps<{
  pages: ListPages;
  filters: GivingProviderEventFilterForm;
  filterState: AdminFilterBarState;
  events: PaymentProviderEvent[];
  isPending: boolean;
  error: unknown;
  refreshError: unknown;
  dateTime: (value: string | null | undefined) => string;
  label: (group: GivingLabelGroup, value: string) => string;
}>();

defineEmits<{
  open: [event: PaymentProviderEvent];
  retry: [];
}>();

const { t } = useI18n();
const statusItems = computed(() =>
  givingStatusItems(t, "eventStatus", ["received", "processed", "ignored", "failed"])
);
</script>

<template>
  <v-card>
    <AdminPanelHeader
      class="px-4 pt-4"
      :title="t('givingPage.events.title')"
      :subtitle="t('givingPage.events.subtitle')"
    />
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
        :label="t('givingPage.transactions.status')"
        :items="statusItems"
      />
    </AdminFilterBar>
    <v-divider />
    <GivingRefreshError :error="refreshError" @retry="$emit('retry')" />
    <AdminDataState
      :pending="isPending"
      :error-message="error ? formatApiErrorMessage(error, t) : ''"
      :empty="events.length === 0"
      :empty-title="emptyListText(t, filterState, 'No payment provider events match the current filters.', 'empty.providerEvents')"
      empty-icon="mdi-bell-outline"
    >
      <AdminResponsiveTable>
        <template #desktop>
          <v-table hover>
            <thead>
              <tr>
                <th>{{ t("Event type") }}</th>
                <th>{{ t("Provider") }}</th>
                <th>{{ t("Status") }}</th>
                <th>{{ t("Provider event ID") }}</th>
                <th>{{ t("Received") }}</th>
                <th>{{ t("Processed") }}</th>
              </tr>
            </thead>
            <tbody>
              <AdminTableActionRow
                v-for="event in events"
                :key="event.id"
                @activate="$emit('open', event)"
              >
                <td>
                  <div class="font-weight-medium">{{ event.eventType }}</div>
                  <div v-if="event.errorMessage" class="giving-events__error text-caption">
                    {{ event.errorMessage }}
                  </div>
                </td>
                <td class="text-no-wrap">{{ label("provider", event.provider) }}</td>
                <td>
                  <AdminStatusBadge
                    :label="label('eventStatus', event.status)"
                    :tone="givingEventStatusTone(event.status)"
                  />
                </td>
                <td class="text-medium-emphasis">{{ event.providerEventId }}</td>
                <td class="text-no-wrap">{{ dateTime(event.receivedAt) }}</td>
                <td class="text-no-wrap" :class="{ 'giving-events__empty': !event.processedAt }">
                  {{ dateTime(event.processedAt) }}
                </td>
              </AdminTableActionRow>
            </tbody>
          </v-table>
        </template>
        <template #mobile>
          <AdminMobileRecord
            v-for="event in events"
            :key="event.id"
            @activate="$emit('open', event)"
          >
            <strong>{{ event.eventType }}</strong>
            <span>{{ label("provider", event.provider) }} · {{ event.providerEventId }}</span>
            <span>{{ t("Received") }}: {{ dateTime(event.receivedAt) }}</span>
            <span>{{ t("Processed") }}: {{ dateTime(event.processedAt) }}</span>
            <span v-if="event.errorMessage">{{ event.errorMessage }}</span>
            <template #trailing>
              <AdminStatusBadge
                :label="label('eventStatus', event.status)"
                :tone="givingEventStatusTone(event.status)"
              />
            </template>
          </AdminMobileRecord>
        </template>
      </AdminResponsiveTable>
    </AdminDataState>
    <AdminLoadMore :pages="pages" />
  </v-card>
</template>

<style scoped>
.giving-events__error {
  color: var(--mbc-danger);
}

.giving-events__empty {
  color: var(--mbc-text-3);
}
</style>
