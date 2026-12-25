<script setup lang="ts">
import type { GivingTransaction } from "@mbc/api-contracts";
import { computed } from "vue";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import { useI18n } from "@/core/i18n/i18n";
import type { ListPages } from "@/core/query/use_paged_list_query";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterText from "@/core/ui/AdminFilterText.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
import AdminLoadMore from "@/core/ui/AdminLoadMore.vue";
import AdminMobileRecord from "@/core/ui/AdminMobileRecord.vue";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import AdminTableActionRow from "@/core/ui/AdminTableActionRow.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";

import type { GivingTransactionFilterForm } from "../giving_workspace_models";
import {
  givingReconciliationItems,
  givingStatusItems,
  givingStatusTone,
  type GivingLabelGroup
} from "../giving_presenters";
import GivingRefreshError from "./GivingRefreshError.vue";

defineProps<{
  pages: ListPages;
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
const reconciliationItems = computed(() => givingReconciliationItems(t));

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
    <AdminPanelHeader
      class="px-4 pt-4"
      :title="t('givingPage.transactions.title')"
      :subtitle="t('givingPage.transactions.subtitle')"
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
        v-model="filters.year"
        :label="t('givingPage.year')"
        :items="yearItems"
        :set="filters.year !== yearItems[0]?.value"
      />
      <AdminFilterSelect
        v-model="filters.status"
        :label="t('givingPage.transactions.status')"
        :items="statusItems"
      />
      <AdminFilterSelect
        v-model="filters.reconciliationStatus"
        :label="t('givingDrawer.transaction.reconciliation')"
        :items="reconciliationItems"
      />
      <AdminFilterSelect
        v-model="filters.fundId"
        picker
        :label="t('givingPage.transactions.fund')"
        :items="fundItems"
        :no-data-text="t('filters.noMatches')"
      />
      <AdminFilterText
        v-model="filters.category"
        :label="t('givingPage.transactions.category')"
      />
    </AdminFilterBar>
    <v-divider />
    <GivingRefreshError :error="refreshError" @retry="$emit('retry')" />
    <AdminDataState
      :pending="isPending"
      :error-message="error ? formatApiErrorMessage(error, t) : ''"
      :empty="transactions.length === 0"
      :empty-title="t('givingPage.transactions.empty')"
      empty-icon="mdi-hand-heart-outline"
    >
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
              <AdminTableActionRow
                v-for="transaction in transactions"
                :key="transaction.id"
                @activate="$emit('open', transaction)"
              >
                <td class="giving-transactions__donor">
                  <div class="font-weight-medium text-truncate">
                    {{ transaction.donorName || t("Anonymous") }}
                  </div>
                  <div class="text-caption text-medium-emphasis text-truncate">
                    {{ transaction.donorEmail || transaction.userId || t("No ID") }}
                  </div>
                </td>
                <td class="admin-num font-weight-medium text-no-wrap">
                  {{ dollars(transaction.amountCents) }}
                </td>
                <td class="giving-transactions__fund">
                  <template v-if="transaction.fundId">{{ fundName(transaction.fundId) }}</template>
                  <span v-else class="giving-transactions__empty">—</span>
                </td>
                <td class="text-no-wrap">{{ label("category", transaction.category) }}</td>
                <td class="text-no-wrap">
                  <AdminStatusBadge
                    :label="label('transactionStatus', transaction.status)"
                    :tone="givingStatusTone(transaction.status)"
                  />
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
          <AdminMobileRecord
            v-for="transaction in transactions"
            :key="transaction.id"
            @activate="$emit('open', transaction)"
          >
            <strong>{{ transaction.donorName || t("Anonymous") }}</strong>
            <span>{{ dollars(transaction.amountCents) }} · {{ fundName(transaction.fundId) }}</span>
            <span>{{ label("category", transaction.category) }} · {{ dateTime(transaction.givenAt) }}</span>
            <template #trailing>
              <AdminStatusBadge
                :label="label('transactionStatus', transaction.status)"
                :tone="givingStatusTone(transaction.status)"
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

.giving-transactions__empty {
  color: var(--mbc-text-3);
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
