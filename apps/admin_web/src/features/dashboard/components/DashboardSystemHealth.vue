<script setup lang="ts">
import type { AdminDashboardResponse, DashboardHealthItem } from "@mbc/api-contracts";
import { useI18n } from "@/core/i18n/i18n";
import {
  dashboardHealthAsOf,
  formatDashboardCount
} from "../dashboard_presenters";

const props = defineProps<{ health: DashboardHealthItem[]; snapshot: AdminDashboardResponse["snapshot"] }>();
defineEmits<{ open: [path: string] }>();
const { locale, t } = useI18n();

</script>

<template>
  <v-card class="dashboard-panel pa-5">
    <div class="section-heading">{{ t("dashboard.systemStatus") }}</div>
    <div class="text-caption text-medium-emphasis mt-1">{{ dashboardHealthAsOf(props.snapshot.generatedAt, t, locale) }}</div>
    <div class="dashboard-health mt-4">
      <component
        :is="item.path ? 'button' : 'div'"
        v-for="item in health"
        :key="item.id"
        :type="item.path ? 'button' : undefined"
        :class="[
          'dashboard-health__row',
          { 'dashboard-health__button': item.path }
        ]"
        @click="item.path && $emit('open', item.path)"
      >
        <div class="d-flex align-center ga-3"><v-icon :icon="item.id === 'failed_jobs' ? 'mdi-alert-circle-outline' : 'mdi-progress-clock'" size="20" /><span>{{ t(item.labelKey) }}</span></div>
        <div class="d-flex align-center ga-2"><span :class="['status-dot', `status-dot--${item.status}`]" /><strong>{{ formatDashboardCount(item.value, locale) }}</strong></div>
      </component>
    </div>
  </v-card>
</template>

<style scoped>
.dashboard-panel { border: 1px solid rgba(var(--v-theme-on-surface), 0.07); }
.dashboard-health__row { display: flex; min-height: 52px; align-items: center; justify-content: space-between; gap: 16px; border-top: 1px solid rgba(var(--v-theme-on-surface), 0.07); }
.dashboard-health__row:first-child { border-top: 0; }
.dashboard-health__button { width: 100%; padding: 0; color: inherit; background: transparent; font: inherit; cursor: pointer; }
.dashboard-health__button:focus-visible { outline: 2px solid rgb(var(--v-theme-primary)); outline-offset: 2px; }
.status-dot { width: 8px; height: 8px; border-radius: 50%; background: rgb(var(--v-theme-secondary)); }
.status-dot--success { background: rgb(var(--v-theme-success)); }
.status-dot--warning { background: rgb(var(--v-theme-warning)); }
.status-dot--error { background: rgb(var(--v-theme-error)); }
.status-dot--healthy { background: rgb(var(--v-theme-success)); }
</style>
