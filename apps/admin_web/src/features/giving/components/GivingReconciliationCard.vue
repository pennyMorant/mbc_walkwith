<script setup lang="ts">
import type { GivingReconciliationResponse } from "@mbc/api-contracts";
import { computed } from "vue";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import { useI18n } from "@/core/i18n/i18n";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
import AdminSection from "@/core/ui/AdminSection.vue";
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
  <AdminSection
    :title="t('givingPage.reconciliation.title')"
    :description="t('givingPage.reconciliation.subtitle')"
  >
    <v-card>
      <AdminFilterBar class="pa-4" :state="filterState">
        <AdminFilterSelect
          v-model="filters.year"
          :label="t('givingPage.year')"
          :items="yearItems"
          :set="filters.year !== yearItems[0]?.value"
        />
        <AdminFilterSelect
          v-model="filters.fundId"
          picker
          :label="t('givingPage.transactions.fund')"
          :items="fundItems"
          :no-data-text="t('filters.noMatches')"
        />
        <AdminFilterSelect
          v-model="filters.status"
          :label="t('givingPage.transactions.status')"
          :items="statusItems"
        />
      </AdminFilterBar>
      <v-divider />
      <v-progress-linear v-if="isPending" indeterminate color="primary" />
      <v-alert v-else-if="error" type="error" variant="tonal" class="ma-4">
        {{ formatApiErrorMessage(error, t) }}
      </v-alert>
      <template v-else>
        <GivingRefreshError :error="refreshError" @retry="$emit('retry')" />
        <!-- One row of the backend's figures, a hairline, then the quieter ones. -->
        <dl class="giving-reconciliation">
          <div
            v-for="item in primary"
            :key="item.id"
            class="giving-reconciliation__figure"
          >
            <dt class="giving-reconciliation__label">{{ item.label }}</dt>
            <dd class="giving-reconciliation__value admin-tabular">{{ item.value }}</dd>
          </div>
        </dl>
        <v-divider />
        <dl class="giving-reconciliation giving-reconciliation--minor">
          <div
            v-for="item in secondary"
            :key="item.id"
            class="giving-reconciliation__figure"
          >
            <dt class="giving-reconciliation__label">{{ item.label }}</dt>
            <dd class="giving-reconciliation__minor admin-tabular">{{ item.value }}</dd>
          </div>
        </dl>
      </template>
    </v-card>
  </AdminSection>
</template>

<style scoped>
/* Figures divided by hairlines: the 1 px gaps show the line colour behind
   the cells, so a wrapped row never leaves a hole. */
.giving-reconciliation {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 1px;
  margin: 0;
  background: var(--mbc-line);
}

.giving-reconciliation__figure {
  min-width: 0;
  padding: var(--mbc-space-lg) var(--mbc-space-xl);
  background: var(--mbc-surface);
}

.giving-reconciliation--minor .giving-reconciliation__figure {
  padding-block: var(--mbc-space-md);
}

.giving-reconciliation__label {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
  font-weight: 500;
}

.giving-reconciliation__value {
  margin: var(--mbc-space-xs) 0 0;
  overflow-wrap: break-word;
  font-size: var(--mbc-size-stat);
  line-height: var(--mbc-leading-stat);
  font-weight: var(--mbc-weight-stat);
  letter-spacing: -0.01em;
}

.giving-reconciliation__minor {
  margin: 2px 0 0;
  font-size: var(--mbc-size-section);
  line-height: var(--mbc-leading-section);
  font-weight: var(--mbc-weight-section);
}

@media (max-width: 599px) {
  .giving-reconciliation {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .giving-reconciliation__figure {
    padding: var(--mbc-space-md) var(--mbc-space-lg);
  }

  .giving-reconciliation__value {
    font-size: var(--mbc-size-title);
    line-height: var(--mbc-leading-title);
  }
}
</style>
