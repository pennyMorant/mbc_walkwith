<script setup lang="ts">
import type { DashboardMetric } from "@mbc/api-contracts";
import { computed } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import AdminSection from "@/core/ui/AdminSection.vue";
import AdminStatGroup from "@/core/ui/AdminStatGroup.vue";

import { formatDashboardMetricValue } from "../dashboard_presenters";

const props = defineProps<{ metrics: DashboardMetric[] }>();
const { locale, t } = useI18n();

const items = computed(() =>
  props.metrics.map((metric) => ({
    id: metric.id,
    label: t(metric.labelKey),
    value: formatDashboardMetricValue(metric, locale.value),
    tone: metric.tone,
    to: metric.path ?? undefined
  }))
);
</script>

<template>
  <AdminSection v-if="items.length > 0" :title="t('dashboard.metricsTitle')">
    <AdminStatGroup :items="items" />
  </AdminSection>
</template>
