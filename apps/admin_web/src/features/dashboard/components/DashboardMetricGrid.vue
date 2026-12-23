<script setup lang="ts">
import type { DashboardMetric } from "@mbc/api-contracts";
import { useI18n } from "@/core/i18n/i18n";
import { formatDashboardMetricValue } from "../dashboard_presenters";

defineProps<{ metrics: DashboardMetric[] }>();
const { locale, t } = useI18n();
function metricValue(metric: DashboardMetric) { return formatDashboardMetricValue(metric, locale.value); }
function metricIcon(metric: DashboardMetric) {
  const icons: Record<string, string> = {
    draft_sermons: "mdi-file-document-edit-outline", published_sermons: "mdi-microphone-outline",
    review_queue: "mdi-clipboard-check-outline", life_posts: "mdi-newspaper-variant-outline",
    event_registrants: "mdi-calendar-account-outline", pending_prayers: "mdi-hands-pray",
    failed_jobs: "mdi-alert-circle-outline", giving_year_total: "mdi-hand-heart-outline",
    giving_transaction_count: "mdi-receipt-text-outline"
  };
  return icons[metric.id] ?? "mdi-chart-box-outline";
}
</script>

<template>
  <section>
    <div class="section-heading">{{ t("dashboard.metricsTitle") }}</div>
    <v-row class="mt-2" dense>
      <v-col v-for="metric in metrics" :key="metric.id" cols="12" sm="6" lg="3">
        <v-card class="dashboard-metric pa-5 h-100" :to="metric.path ?? undefined">
          <div class="d-flex align-start justify-space-between ga-4">
            <div>
              <div class="text-body-2 text-medium-emphasis">{{ t(metric.labelKey) }}</div>
              <div class="dashboard-metric__value mt-2">{{ metricValue(metric) }}</div>
            </div>
            <div :class="['dashboard-metric__icon', `dashboard-metric__icon--${metric.tone}`]">
              <v-icon :icon="metricIcon(metric)" size="23" />
            </div>
          </div>
        </v-card>
      </v-col>
    </v-row>
  </section>
</template>

<style scoped>
.dashboard-metric {
  border-color: var(--admin-border-subtle);
  transition:
    transform var(--motion-fast, 160ms) var(--ease-standard, cubic-bezier(0.2, 0, 0, 1)),
    border-color var(--motion-fast, 160ms) var(--ease-standard, cubic-bezier(0.2, 0, 0, 1)),
    box-shadow var(--motion-fast, 160ms) var(--ease-standard, cubic-bezier(0.2, 0, 0, 1));
}

@media (hover: hover) {
  .dashboard-metric:hover {
    transform: translateY(-2px);
    border-color: color-mix(in srgb, rgb(var(--v-theme-primary)) 34%, var(--admin-border-subtle));
    box-shadow: var(--admin-shadow-sm);
  }
}

.dashboard-metric__value {
  font-size: 28px;
  line-height: 1.15;
  font-weight: 800;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
}

.dashboard-metric__icon {
  display: flex;
  width: 44px;
  height: 44px;
  flex: 0 0 44px;
  align-items: center;
  justify-content: center;
  border-radius: 12px;
  color: rgb(var(--v-theme-primary));
  background: color-mix(in srgb, rgb(var(--v-theme-primary)) 12%, transparent);
}

.dashboard-metric__icon--warning {
  color: rgb(var(--v-theme-warning));
  background: color-mix(in srgb, rgb(var(--v-theme-warning)) 12%, transparent);
}

.dashboard-metric__icon--error {
  color: rgb(var(--v-theme-error));
  background: color-mix(in srgb, rgb(var(--v-theme-error)) 12%, transparent);
}

.dashboard-metric__icon--info {
  color: rgb(var(--v-theme-info));
  background: color-mix(in srgb, rgb(var(--v-theme-info)) 12%, transparent);
}

.dashboard-metric__icon--success {
  color: rgb(var(--v-theme-success));
  background: color-mix(in srgb, rgb(var(--v-theme-success)) 12%, transparent);
}
</style>
