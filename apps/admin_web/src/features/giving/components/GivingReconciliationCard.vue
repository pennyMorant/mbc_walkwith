<script setup lang="ts">
import type { GivingReconciliationResponse } from "@mbc/api-contracts";
import { computed } from "vue";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import { useI18n } from "@/core/i18n/i18n";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";

import type { GivingReconciliationFilterForm } from "../giving_workspace_models";
import { givingStatusItems } from "../giving_presenters";
import GivingRefreshError from "./GivingRefreshError.vue";

const props = defineProps<{
  filters: GivingReconciliationFilterForm;
  filterState: AdminFilterBarState;
  fundItems: Array<{ title: string; value: string }>;
  yearItems: Array<{ title: string; value: number }>;
  reconciliation: GivingReconciliationResponse | undefined;
  isPending: boolean;
  error: unknown;
  refreshError: unknown;
  dollars: (amountCents: number | undefined) => string;
}>();

defineEmits<{ retry: [] }>();

const { t } = useI18n();
const statusItems = computed(() =>
  givingStatusItems(t, "reconciliationStatus", [
    "unreconciled",
    "reconciled",
    "needs_review"
  ])
);
// Amounts and counts come from the backend reconciliation as they are.
const primary = computed(() => [
  { id: "gross", label: t("givingPage.reconciliation.gross"), value: props.dollars(props.reconciliation?.grossAmountCents) },
  { id: "fees", label: t("givingPage.reconciliation.fees"), value: props.dollars(props.reconciliation?.feeCents) },
  { id: "net", label: t("givingPage.reconciliation.net"), value: props.dollars(props.reconciliation?.netAmountCents) },
  { id: "review", label: t("givingPage.reconciliation.needsReview"), value: props.reconciliation?.needsReviewCount ?? 0 }
]);
const secondary = computed(() => [
  { id: "refunded", label: t("givingPage.reconciliation.refunded"), value: props.dollars(props.reconciliation?.refundedAmountCents) },
  { id: "disputed", label: t("givingPage.reconciliation.disputed"), value: props.dollars(props.reconciliation?.disputedAmountCents) },
  { id: "payouts", label: t("givingPage.reconciliation.payouts"), value: props.reconciliation?.payoutCount ?? 0 },
  { id: "unreconciled", label: t("givingPage.reconciliation.unreconciled"), value: props.reconciliation?.unreconciledCount ?? 0 }
]);
</script>

<template>
  <v-card class="mt-6">
    <div class="pa-5">
      <AdminPanelHeader
        :title="t('givingPage.reconciliation.title')"
        :subtitle="t('givingPage.reconciliation.subtitle')"
      />
      <AdminFilterBar class="mt-4" :state="filterState">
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
          v-model="filters.fundId"
          class="admin-filter-control"
          :label="t('givingPage.transactions.fund')"
          :items="fundItems"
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
      </AdminFilterBar>
    </div>
    <v-divider />
    <v-progress-linear v-if="isPending" indeterminate color="primary" />
    <v-alert v-else-if="error" type="error" variant="tonal" class="ma-4">
      {{ formatApiErrorMessage(error, t) }}
    </v-alert>
    <template v-else>
      <GivingRefreshError :error="refreshError" @retry="$emit('retry')" />
      <div class="giving-reconciliation pa-5">
        <div class="giving-reconciliation__grid">
          <div
            v-for="item in primary"
            :key="item.id"
            class="giving-reconciliation__tile"
          >
            <div class="giving-reconciliation__label">{{ item.label }}</div>
            <div class="giving-reconciliation__value admin-tabular">{{ item.value }}</div>
          </div>
        </div>
        <dl class="giving-reconciliation__grid giving-reconciliation__secondary mt-4">
          <div v-for="item in secondary" :key="item.id">
            <dt class="giving-reconciliation__label">{{ item.label }}</dt>
            <dd class="giving-reconciliation__minor admin-tabular">{{ item.value }}</dd>
          </div>
        </dl>
      </div>
    </template>
  </v-card>
</template>

<style scoped>
.giving-reconciliation__grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 12px;
}

.giving-reconciliation__tile {
  min-width: 0;
  padding: 14px 16px;
  border: 1px solid var(--admin-border-subtle);
  border-radius: 12px;
}

.giving-reconciliation__label {
  color: rgba(var(--v-theme-on-surface), 0.64);
  font-size: 13px;
  font-weight: 600;
}

.giving-reconciliation__value {
  margin-top: 4px;
  overflow-wrap: anywhere;
  font-size: 20px;
  font-weight: 700;
  line-height: 1.2;
}

.giving-reconciliation__secondary {
  margin: 0;
  padding-inline: 16px;
}

.giving-reconciliation__minor {
  margin: 2px 0 0;
  font-weight: 700;
}

@media (max-width: 600px) {
  .giving-reconciliation__grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .giving-reconciliation__value {
    font-size: 18px;
  }
}
</style>
