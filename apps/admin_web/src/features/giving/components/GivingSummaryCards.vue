<script setup lang="ts">
import type { GivingSummary } from "@mbc/api-contracts";
import { computed } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import AdminStatGroup from "@/core/ui/AdminStatGroup.vue";

const props = defineProps<{
  summary: GivingSummary | undefined;
  /** Says which gifts the totals count (year, and whether filters narrow them). */
  caption: string;
  dollars: (amountCents: number | undefined) => string;
}>();

const { t } = useI18n();
const items = computed(() => [
  { id: "total", label: t("givingPage.totals.total"), value: props.dollars(props.summary?.totalAmountCents) },
  { id: "gifts", label: t("givingPage.totals.gifts"), value: props.summary?.transactionCount ?? 0 },
  { id: "donors", label: t("givingPage.totals.donors"), value: props.summary?.donorCount ?? 0 }
]);
</script>

<template>
  <section class="giving-totals" :aria-label="caption">
    <div class="giving-totals__caption">{{ caption }}</div>
    <AdminStatGroup class="mt-2" :items="items" />
  </section>
</template>

<style scoped>
.giving-totals {
  margin-top: var(--mbc-space-xl);
}

.giving-totals__caption {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
  font-weight: 500;
}
</style>
