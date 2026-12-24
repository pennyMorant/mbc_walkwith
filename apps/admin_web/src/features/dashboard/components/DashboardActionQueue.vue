<script setup lang="ts">
import type { DashboardActionItem } from "@mbc/api-contracts";
import { useI18n } from "@/core/i18n/i18n";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";
import {
  dashboardAttentionTone,
  dashboardQueueIcon,
  formatDashboardCount
} from "../dashboard_presenters";

defineProps<{ items: DashboardActionItem[] }>();
defineEmits<{ open: [path: string] }>();
const { locale, t } = useI18n();
</script>

<template>
  <!-- The page's one focal card: today's work comes before every total. -->
  <v-card class="dashboard-queue-card">
    <AdminPanelHeader :title="t('dashboard.todayQueue')" />
    <div v-if="items.length > 0" class="dashboard-queue mt-4">
      <button
        v-for="item in items"
        :key="item.id"
        type="button"
        class="dashboard-queue__item"
        @click="$emit('open', item.path)"
      >
        <v-icon
          :icon="dashboardQueueIcon(item.id)"
          size="18"
          :class="['dashboard-queue__icon', `dashboard-queue__icon--${dashboardAttentionTone(item.tone)}`]"
        />
        <div class="dashboard-queue__copy">
          <span class="dashboard-queue__label">{{ t(item.labelKey) }}</span>
          <span class="dashboard-queue__summary">{{ t(item.summaryKey) }}</span>
        </div>
        <span class="dashboard-queue__count">
          {{ formatDashboardCount(item.count, locale) }}
        </span>
        <v-icon icon="mdi-chevron-right" size="16" class="dashboard-queue__chevron" aria-hidden="true" />
      </button>
    </div>
    <div v-else class="dashboard-empty mt-4">
      <v-icon icon="mdi-check-circle-outline" size="18" class="dashboard-empty__icon" />
      <span>{{ t("dashboard.noPendingWork") }}</span>
    </div>
  </v-card>
</template>

<style scoped>
/* Card padding 20, 16 on phones; items share an inset grid divided by hairlines. */
.dashboard-queue-card { padding: calc(var(--mbc-space-lg) + var(--mbc-space-xs)); }
.dashboard-queue { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 1px; overflow: hidden; border-radius: var(--mbc-radius-md); background: var(--mbc-line); }
.dashboard-queue__item { display: grid; min-width: 0; grid-template-columns: auto minmax(0, 1fr) auto auto; align-items: center; gap: var(--mbc-space-md); padding: var(--mbc-space-md) var(--mbc-space-lg); border: 0; color: inherit; background: var(--mbc-surface-subtle); text-align: start; font: inherit; cursor: pointer; transition: background-color var(--mbc-duration-fast) var(--mbc-ease-standard); }
.dashboard-queue__item:focus-visible { outline: 2px solid var(--mbc-accent); outline-offset: -2px; }
.dashboard-queue__icon { color: var(--mbc-text-2); }
.dashboard-queue__chevron { color: var(--mbc-text-3); }
.dashboard-queue__icon--warning { color: var(--mbc-warning); }
.dashboard-queue__icon--danger { color: var(--mbc-danger); }
.dashboard-queue__copy { display: flex; min-width: 0; flex-direction: column; gap: 2px; }
.dashboard-queue__label { font-size: var(--mbc-size-body); line-height: var(--mbc-leading-body); font-weight: 500; }
.dashboard-queue__summary { overflow: hidden; color: var(--mbc-text-2); font-size: var(--mbc-size-caption); line-height: var(--mbc-leading-caption); text-overflow: ellipsis; white-space: nowrap; }
.dashboard-queue__count { font-size: var(--mbc-size-title); line-height: var(--mbc-leading-title); font-weight: var(--mbc-weight-stat); font-variant-numeric: tabular-nums; }
.dashboard-empty { display: flex; min-height: 72px; align-items: center; gap: var(--mbc-space-sm); color: var(--mbc-text-2); }
.dashboard-empty__icon { color: var(--mbc-success); }
@media (hover: hover) {
  .dashboard-queue__item:hover { background: var(--mbc-surface-hover); }
}
@media (max-width: 700px) { .dashboard-queue { grid-template-columns: 1fr; } }
@media (max-width: 599px) { .dashboard-queue-card { padding: var(--mbc-space-lg); } }
</style>
