<script setup lang="ts">
import type {
  PaymentProviderEvent,
  PaymentProviderEventStatus
} from "@mbc/api-contracts";
import { computed } from "vue";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import { useI18n } from "@/core/i18n/i18n";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminMobileRecord from "@/core/ui/AdminMobileRecord.vue";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import AdminTableActionRow from "@/core/ui/AdminTableActionRow.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";

import type { GivingProviderEventFilterForm } from "../giving_workspace_models";
import { givingStatusItems, type GivingLabelGroup } from "../giving_presenters";
import GivingRefreshError from "./GivingRefreshError.vue";

defineProps<{
  filters: GivingProviderEventFilterForm;
  filterState: AdminFilterBarState;
  events: PaymentProviderEvent[];
  isPending: boolean;
  error: unknown;
  refreshError: unknown;
  dateTime: (value: string | null | undefined) => string;
  label: (group: GivingLabelGroup, value: string) => string;
  eventStatusColor: (status: PaymentProviderEventStatus) => string;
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
  <v-card class="mt-6">
    <div class="pa-5">
      <AdminPanelHeader
        :title="t('givingPage.events.title')"
        :subtitle="t('givingPage.events.subtitle')"
      />
      <AdminFilterBar class="mt-4" :state="filterState">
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
          :label="t('givingPage.transactions.status')"
          :items="statusItems"
          density="compact"
          variant="outlined"
          hide-details
        />
      </AdminFilterBar>
    </div>
    <v-divider />
    <v-progress-linear v-if="isPending" indeterminate color="primary" />
    <v-alert v-else-if="error" type="error" variant="tonal" class="ma-4">
      {{ formatApiErrorMessage(error, t) }}
    </v-alert>
    <template v-else>
      <GivingRefreshError :error="refreshError" @retry="$emit('retry')" />
      <AdminResponsiveTable>
        <template #desktop>
          <v-table hover>
      <thead>
        <tr>
          <th>{{ t("Provider") }}</th>
          <th>{{ t("Event type") }}</th>
          <th>{{ t("Status") }}</th>
          <th>{{ t("Provider event ID") }}</th>
          <th>{{ t("Received") }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-if="events.length === 0">
          <td colspan="5" class="text-center text-medium-emphasis py-8">
            {{ t("No payment provider events match the current filters.") }}
          </td>
        </tr>
        <AdminTableActionRow
          v-for="event in events"
          :key="event.id"
          @activate="$emit('open', event)"
        >
          <td>{{ label("provider", event.provider) }}</td>
          <td>{{ event.eventType }}</td>
          <td>
            <v-chip size="small" variant="tonal" :color="eventStatusColor(event.status)">
              {{ label("eventStatus", event.status) }}
            </v-chip>
          </td>
          <td>
            <div>{{ event.providerEventId }}</div>
            <div v-if="event.errorMessage" class="text-caption text-error mt-1">
              {{ event.errorMessage }}
            </div>
          </td>
          <td>
            <div>{{ dateTime(event.receivedAt) }}</div>
            <div class="text-caption text-medium-emphasis">
              {{ t("Processed") }}:
              {{ dateTime(event.processedAt) }}
            </div>
          </td>
        </AdminTableActionRow>
      </tbody>
          </v-table>
        </template>
        <template #mobile>
          <div v-if="events.length === 0" class="text-center text-medium-emphasis py-8 px-4">
            {{ t("No payment provider events match the current filters.") }}
          </div>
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
              <v-chip size="small" variant="tonal" :color="eventStatusColor(event.status)">
                {{ label("eventStatus", event.status) }}
              </v-chip>
            </template>
          </AdminMobileRecord>
        </template>
      </AdminResponsiveTable>
    </template>
  </v-card>
</template>
