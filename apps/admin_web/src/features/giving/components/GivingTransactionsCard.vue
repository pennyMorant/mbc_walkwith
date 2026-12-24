<script setup lang="ts">
import type { GivingTransaction } from "@mbc/api-contracts";
import { computed } from "vue";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import { useI18n } from "@/core/i18n/i18n";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminMobileRecord from "@/core/ui/AdminMobileRecord.vue";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import AdminTableActionRow from "@/core/ui/AdminTableActionRow.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";

import type { GivingTransactionFilterForm } from "../giving_workspace_models";
import { givingStatusItems, type GivingLabelGroup } from "../giving_presenters";
import GivingRefreshError from "./GivingRefreshError.vue";

defineProps<{
  filters: GivingTransactionFilterForm;
  filterState: AdminFilterBarState;
  fundItems: Array<{ title: string; value: string }>;
  yearItems: Array<{ title: string; value: number }>;
  transactions: GivingTransaction[];
  isPending: boolean;
  error: unknown;
  refreshError: unknown;
  dollars: (amountCents: number | undefined) => string;
  dateTime: (value: string | null | undefined) => string;
  fundName: (fundId: string | null) => string;
  label: (group: GivingLabelGroup, value: string) => string;
  statusColor: (status: GivingTransaction["status"]) => string;
}>();

defineEmits<{
  open: [transaction: GivingTransaction];
  retry: [];
}>();

const { t } = useI18n();
const statusItems = computed(() =>
  givingStatusItems(t, "transactionStatus", [
    "pending",
    "succeeded",
    "failed",
    "refunded"
  ])
);

function reference(transaction: GivingTransaction) {
  return (
    transaction.providerTransactionId ||
    transaction.providerCheckoutSessionId ||
    ""
  );
}
</script>

<template>
  <v-card class="giving-transactions">
    <div class="pa-5">
      <AdminPanelHeader
        :title="t('givingPage.transactions.title')"
        :subtitle="t('givingPage.transactions.subtitle')"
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
          v-model="filters.year"
          class="admin-filter-control"
          :label="t('givingPage.year')"
          :items="yearItems"
          density="compact"
          variant="outlined"
          hide-details
        />
        <v-select
          v-model="filters.status"
          class="admin-filter-control"
          :label="t('givingPage.transactions.status')"
          :items="statusItems"
          density="compact"
          variant="outlined"
          hide-details
        />
        <v-select
          v-model="filters.fundId"
          class="admin-filter-control"
          :label="t('givingPage.transactions.fund')"
          :items="fundItems"
          density="compact"
          variant="outlined"
          hide-details
        />
        <v-text-field
          v-model="filters.category"
          class="admin-filter-control"
          :label="t('givingPage.transactions.category')"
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
          <v-table hover class="giving-transactions__table">
            <thead>
              <tr>
                <th>{{ t("givingPage.transactions.donor") }}</th>
                <th class="text-right">{{ t("givingPage.transactions.amount") }}</th>
                <th>{{ t("givingPage.transactions.fund") }}</th>
                <th>{{ t("givingPage.transactions.category") }}</th>
                <th>{{ t("givingPage.transactions.status") }}</th>
                <th class="giving-transactions__payment">
                  {{ t("givingPage.transactions.provider") }}
                </th>
                <th>{{ t("givingPage.transactions.given") }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="transactions.length === 0">
                <td colspan="7" class="text-center text-medium-emphasis py-8">
                  {{ t("givingPage.transactions.empty") }}
                </td>
              </tr>
              <AdminTableActionRow
                v-for="transaction in transactions"
                :key="transaction.id"
                @activate="$emit('open', transaction)"
              >
                <td class="giving-transactions__donor">
                  <div class="font-weight-bold text-truncate">
                    {{ transaction.donorName || t("Anonymous") }}
                  </div>
                  <div class="text-caption text-medium-emphasis text-truncate">
                    {{ transaction.donorEmail || transaction.userId || t("No ID") }}
                  </div>
                </td>
                <td class="admin-num font-weight-semibold text-no-wrap">
                  {{ dollars(transaction.amountCents) }}
                </td>
                <td class="giving-transactions__fund">{{ fundName(transaction.fundId) }}</td>
                <td class="text-no-wrap">{{ label("category", transaction.category) }}</td>
                <td class="text-no-wrap">
                  <v-chip size="small" variant="tonal" :color="statusColor(transaction.status)">
                    {{ label("transactionStatus", transaction.status) }}
                  </v-chip>
                </td>
                <td class="giving-transactions__payment">
                  <div class="text-no-wrap">{{ label("provider", transaction.provider) }}</div>
                  <div
                    v-if="reference(transaction)"
                    class="giving-transactions__reference text-caption text-medium-emphasis"
                  >
                    {{ reference(transaction) }}
                  </div>
                </td>
                <td class="text-no-wrap">{{ dateTime(transaction.givenAt) }}</td>
              </AdminTableActionRow>
            </tbody>
          </v-table>
        </template>
        <template #mobile>
          <div v-if="transactions.length === 0" class="text-center text-medium-emphasis py-8 px-4">
            {{ t("givingPage.transactions.empty") }}
          </div>
          <AdminMobileRecord
            v-for="transaction in transactions"
            :key="transaction.id"
            @activate="$emit('open', transaction)"
          >
            <strong>{{ transaction.donorName || t("Anonymous") }}</strong>
            <span>{{ dollars(transaction.amountCents) }} · {{ fundName(transaction.fundId) }}</span>
            <span>{{ label("category", transaction.category) }} · {{ dateTime(transaction.givenAt) }}</span>
            <template #trailing>
              <v-chip size="small" variant="tonal" :color="statusColor(transaction.status)">
                {{ label("transactionStatus", transaction.status) }}
              </v-chip>
            </template>
          </AdminMobileRecord>
        </template>
      </AdminResponsiveTable>
    </template>
  </v-card>
</template>

<style scoped>
/* The table fits the card at 1280 px with the navigation open; when the card
 * is narrower the payment column steps back (its reference is in the
 * transaction drawer). */
.giving-transactions {
  container-type: inline-size;
}

.giving-transactions__donor {
  max-width: 240px;
}

.giving-transactions__fund {
  min-width: 96px;
}

.giving-transactions__reference {
  max-width: 150px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@container (max-width: 1040px) {
  .giving-transactions__payment {
    display: none;
  }
}
</style>
