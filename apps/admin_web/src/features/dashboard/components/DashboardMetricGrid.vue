<script setup lang="ts">
import type { DashboardMetric } from "@mbc/api-contracts";
import { computed } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import AdminMetricGrid from "@/core/ui/AdminMetricGrid.vue";

import { formatDashboardMetricValue } from "../dashboard_presenters";

const props = defineProps<{ metrics: DashboardMetric[] }>();
const { locale, t } = useI18n();

const icons: Record<string, string> = {
  draft_sermons: "mdi-file-document-edit-outline",
  published_sermons: "mdi-microphone-outline",
  review_queue: "mdi-clipboard-check-outline",
  life_posts: "mdi-newspaper-variant-outline",
  life_review_queue: "mdi-clipboard-check-outline",
  event_registrants: "mdi-calendar-account-outline",
  pending_prayers: "mdi-hands-pray",
  failed_jobs: "mdi-alert-circle-outline",
  giving_year_total: "mdi-hand-heart-outline",
  giving_transaction_count: "mdi-receipt-text-outline"
};

const items = computed(() =>
  props.metrics.map((metric) => ({
    id: metric.id,
    label: t(metric.labelKey),
    value: formatDashboardMetricValue(metric, locale.value),
    icon: icons[metric.id] ?? "mdi-chart-box-outline",
    tone: metric.tone,
    to: metric.path ?? undefined
  }))
);
</script>

<template>
  <section v-if="items.length > 0">
    <div class="section-heading">{{ t("dashboard.metricsTitle") }}</div>
    <AdminMetricGrid class="mt-3" :items="items" />
  </section>
</template>
