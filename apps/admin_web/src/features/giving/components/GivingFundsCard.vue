<script setup lang="ts">
import type { GivingFund } from "@mbc/api-contracts";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import { useI18n } from "@/core/i18n/i18n";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";

import { givingGiftCount } from "../giving_presenters";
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

const { optionItems, t } = useI18n();
</script>

<template>
  <v-card class="pa-5 giving-funds">
    <AdminPanelHeader
      :title="t('givingPage.funds.title')"
      :subtitle="t('givingPage.funds.subtitle')"
    >
      <template #actions>
        <v-btn
          v-if="canManage"
          color="primary"
          variant="tonal"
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
        :items="optionItems(['', 'draft', 'active', 'paused', 'archived'])"
        density="compact"
        variant="outlined"
        hide-details
      />
    </AdminFilterBar>

    <v-progress-linear v-if="isPending" class="mt-4" indeterminate />
    <v-alert v-else-if="error" type="error" variant="tonal" class="mt-4">
      {{ formatApiErrorMessage(error, t) }}
    </v-alert>
    <template v-else>
      <GivingRefreshError :error="refreshError" @retry="$emit('retry')" />
      <div
        v-if="funds.length === 0"
        class="text-body-2 text-medium-emphasis mt-4"
      >
        {{ t("givingPage.funds.empty") }}
      </div>
      <v-list v-else density="compact" class="mt-3 py-0">
        <v-list-item
          v-for="fund in funds"
          :key="fund.id"
          class="giving-funds__item px-0"
          @click="$emit('open', fund)"
        >
          <template #title>
            <div class="d-flex align-center flex-wrap ga-2">
              <span class="font-weight-bold">{{ fund.name }}</span>
              <v-chip size="x-small" variant="tonal">
                {{ t(fund.status) }}
              </v-chip>
            </div>
          </template>
          <template #subtitle>
            <div class="giving-funds__description">
              {{ fund.description || fund.code }}
            </div>
            <div v-if="fundProgress(fund) !== null" class="mt-2">
              <v-progress-linear
                :model-value="fundProgress(fund) ?? 0"
                color="primary"
                height="5"
                rounded
              />
              <div class="text-caption text-medium-emphasis admin-tabular mt-1">
                {{ dollars(fund.totalAmountCents) }} / {{ dollars(fund.targetAmountCents ?? 0) }}
              </div>
            </div>
          </template>
          <template #append>
            <div class="text-right ps-3">
              <div class="font-weight-bold admin-tabular text-no-wrap">
                {{ dollars(fund.totalAmountCents) }}
              </div>
              <div class="text-caption text-medium-emphasis admin-tabular text-no-wrap">
                {{ givingGiftCount(t, fund.transactionCount) }}
              </div>
            </div>
          </template>
        </v-list-item>
      </v-list>
    </template>
  </v-card>
</template>

<style scoped>
.giving-funds__description {
  white-space: normal;
  overflow-wrap: anywhere;
}
</style>
