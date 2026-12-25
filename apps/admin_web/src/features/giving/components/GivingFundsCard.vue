<script setup lang="ts">
import type { GivingFund } from "@mbc/api-contracts";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import { useI18n } from "@/core/i18n/i18n";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";

import {
  givingFundStatusTone,
  givingGiftCount,
  givingLabel,
  givingStatusItems
} from "../giving_presenters";
import type { GivingFundFilterForm } from "../giving_workspace_models";
import GivingRefreshError from "./GivingRefreshError.vue";

defineProps<{
  filters: GivingFundFilterForm;
  filterState: AdminFilterBarState;
  funds: GivingFund[];
  canManage: boolean;
  isPending: boolean;
  error: unknown;
  refreshError: unknown;
  dollars: (amountCents: number | undefined) => string;
  fundProgress: (fund: GivingFund) => number | null;
}>();

defineEmits<{
  create: [];
  open: [fund: GivingFund];
  retry: [];
}>();

const { t } = useI18n();
</script>

<template>
  <v-card>
    <AdminPanelHeader
      class="px-4 pt-4"
      :title="t('givingPage.funds.title')"
      :subtitle="t('givingPage.funds.subtitle')"
    >
      <template #actions>
        <v-btn
          v-if="canManage"
          variant="outlined"
          prepend-icon="mdi-plus"
          @click="$emit('create')"
        >
          {{ t("givingPage.funds.new") }}
        </v-btn>
        <v-chip v-else size="small" variant="tonal">
          {{ t("givingPage.funds.readOnly") }}
        </v-chip>
      </template>
    </AdminPanelHeader>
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
        :items="givingStatusItems(t, 'fundStatus', ['draft', 'active', 'paused', 'archived'])"
      />
    </AdminFilterBar>
    <v-divider />
    <GivingRefreshError :error="refreshError" @retry="$emit('retry')" />
    <AdminDataState
      :pending="isPending"
      :error-message="error ? formatApiErrorMessage(error, t) : ''"
      :empty="funds.length === 0"
      :empty-title="t('givingPage.funds.empty')"
      empty-icon="mdi-piggy-bank-outline"
    >
      <ul class="giving-funds">
        <li v-for="fund in funds" :key="fund.id">
          <button type="button" class="giving-funds__row" @click="$emit('open', fund)">
            <span class="giving-funds__main">
              <span class="giving-funds__title">
                <span class="giving-funds__name">{{ fund.name }}</span>
                <AdminStatusBadge
                  :label="givingLabel(t, 'fundStatus', fund.status)"
                  :tone="givingFundStatusTone(fund.status)"
                />
              </span>
              <span class="giving-funds__description">
                {{ fund.description || fund.code }}
              </span>
              <span v-if="fundProgress(fund) !== null" class="giving-funds__progress">
                <span class="admin-viz-track" role="presentation">
                  <span
                    class="admin-viz-fill giving-funds__fill"
                    :style="{ width: `${fundProgress(fund) ?? 0}%` }"
                  />
                </span>
                <span class="giving-funds__meta admin-tabular">
                  {{ dollars(fund.totalAmountCents) }} / {{ dollars(fund.targetAmountCents ?? 0) }}
                </span>
              </span>
            </span>
            <span class="giving-funds__figure">
              <span class="giving-funds__total admin-tabular">
                {{ dollars(fund.totalAmountCents) }}
              </span>
              <span class="giving-funds__meta admin-tabular">
                {{ givingGiftCount(t, fund.transactionCount) }}
              </span>
            </span>
          </button>
        </li>
      </ul>
    </AdminDataState>
  </v-card>
</template>

<style scoped>
/* Fund rows: the name and a quieter line, the total at the row's end, a
   hairline between rows; the whole row opens the fund. */
.giving-funds {
  margin: 0;
  padding: 0;
  list-style: none;
}

.giving-funds li + li {
  border-top: 1px solid var(--mbc-line);
}

.giving-funds__row {
  display: grid;
  width: 100%;
  min-height: 48px;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--mbc-space-lg);
  padding: var(--mbc-space-sm) var(--mbc-space-lg);
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background-color var(--mbc-duration-fast) var(--mbc-ease-standard);
}

@media (hover: hover) {
  .giving-funds__row:hover {
    background: var(--mbc-surface-hover);
  }
}

.giving-funds__row:focus-visible {
  outline: 2px solid var(--mbc-accent);
  outline-offset: -2px;
}

.giving-funds__main,
.giving-funds__figure {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 2px;
}

.giving-funds__figure {
  align-items: flex-end;
  text-align: right;
  white-space: nowrap;
}

.giving-funds__title {
  display: flex;
  min-width: 0;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--mbc-space-sm);
}

.giving-funds__name,
.giving-funds__total {
  font-size: var(--mbc-size-table);
  line-height: var(--mbc-leading-table);
  font-weight: 500;
}

.giving-funds__description,
.giving-funds__meta {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
  overflow-wrap: anywhere;
}

.giving-funds__progress {
  display: grid;
  max-width: 280px;
  gap: var(--mbc-space-xs);
  margin-top: var(--mbc-space-xs);
}

.giving-funds__fill {
  display: block;
}
</style>
