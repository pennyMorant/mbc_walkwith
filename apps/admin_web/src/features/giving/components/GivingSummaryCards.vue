<script setup lang="ts">
import type { GivingSummary } from "@mbc/api-contracts";
import { computed } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import AdminMetricGrid from "@/core/ui/AdminMetricGrid.vue";

const props = defineProps<{
  summary: GivingSummary | undefined;
  /** Says which gifts the totals count (year, and whether filters narrow them). */
  caption: string;
  dollars: (amountCents: number | undefined) => string;
}>();

const { t } = useI18n();
const items = computed(() => [
  { id: "total", label: t("givingPage.totals.total"), value: props.dollars(props.summary?.totalAmountCents), icon: "mdi-hand-heart-outline", tone: "success" as const },
  { id: "gifts", label: t("givingPage.totals.gifts"), value: props.summary?.transactionCount ?? 0, icon: "mdi-receipt-text-outline", tone: "primary" as const },
  { id: "donors", label: t("givingPage.totals.donors"), value: props.summary?.donorCount ?? 0, icon: "mdi-account-group-outline", tone: "info" as const }
]);
</script>

<template>
  <section class="giving-totals" :aria-label="caption">
    <div class="giving-totals__caption">{{ caption }}</div>
    <AdminMetricGrid class="mt-2" :items="items" />
  </section>
</template>

<style scoped>
.giving-totals {
  margin-top: 20px;
}

.giving-totals__caption {
  color: rgba(var(--v-theme-on-surface), 0.64);
  font-size: 13px;
  font-weight: 600;
}

.giving-totals :deep(.admin-metric-grid) {
  margin-top: 8px;
}
</style>
