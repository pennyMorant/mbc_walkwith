<script setup lang="ts">
import type { GivingFund } from "@mbc/api-contracts";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import { useI18n } from "@/core/i18n/i18n";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
import AdminSection from "@/core/ui/AdminSection.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";

import { givingFundStatusTone, givingGiftCount } from "../giving_presenters";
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
  <AdminSection
    :title="t('givingPage.funds.title')"
    :description="t('givingPage.funds.subtitle')"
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

    <v-card>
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
          :items="optionItems(['', 'draft', 'active', 'paused', 'archived'])"
        />
      </AdminFilterBar>
      <v-divider />

      <v-progress-linear v-if="isPending" indeterminate color="primary" />
      <v-alert v-else-if="error" type="error" variant="tonal" class="ma-4">
        {{ formatApiErrorMessage(error, t) }}
      </v-alert>
      <template v-else>
        <GivingRefreshError :error="refreshError" @retry="$emit('retry')" />
        <div
          v-if="funds.length === 0"
          class="text-body-2 text-medium-emphasis text-center py-8 px-4"
        >
          {{ t("givingPage.funds.empty") }}
        </div>
        <v-list v-else class="giving-funds py-0">
          <v-list-item
            v-for="fund in funds"
            :key="fund.id"
            class="giving-funds__item"
            rounded="0"
            @click="$emit('open', fund)"
          >
            <template #title>
              <div class="giving-funds__title">
                <span class="font-weight-semibold">{{ fund.name }}</span>
                <AdminStatusBadge
                  :label="t(fund.status)"
                  :tone="givingFundStatusTone(fund.status)"
                />
              </div>
            </template>
            <template #subtitle>
              <div class="giving-funds__description">
                {{ fund.description || fund.code }}
              </div>
              <div v-if="fundProgress(fund) !== null" class="mt-2">
                <div class="admin-viz-track" role="presentation">
                  <div class="admin-viz-fill" :style="{ width: `${fundProgress(fund) ?? 0}%` }" />
                </div>
                <div class="text-caption text-medium-emphasis admin-tabular mt-1">
                  {{ dollars(fund.totalAmountCents) }} / {{ dollars(fund.targetAmountCents ?? 0) }}
                </div>
              </div>
            </template>
            <template #append>
              <div class="text-right ps-3">
                <div class="font-weight-semibold admin-tabular text-no-wrap">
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
  </AdminSection>
</template>

<style scoped>
.giving-funds__item {
  min-height: 64px;
  padding-inline: var(--mbc-space-lg);
}

.giving-funds__item + .giving-funds__item {
  border-top: 1px solid var(--mbc-line);
}

.giving-funds__title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--mbc-space-sm);
}

.giving-funds__description {
  white-space: normal;
  overflow-wrap: anywhere;
}
</style>
