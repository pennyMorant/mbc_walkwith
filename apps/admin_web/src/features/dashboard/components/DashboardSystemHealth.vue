<script setup lang="ts">
import type { AdminDashboardResponse, DashboardHealthItem } from "@mbc/api-contracts";
import { useI18n } from "@/core/i18n/i18n";
import AdminSection from "@/core/ui/AdminSection.vue";
import {
  dashboardAttentionTone,
  dashboardHealthAsOf,
  dashboardHealthIcon,
  formatDashboardCount
} from "../dashboard_presenters";

const props = defineProps<{ health: DashboardHealthItem[]; snapshot: AdminDashboardResponse["snapshot"] }>();
defineEmits<{ open: [path: string] }>();
const { locale, t } = useI18n();

</script>

<template>
  <AdminSection
    :title="t('dashboard.systemStatus')"
    :description="dashboardHealthAsOf(props.snapshot.generatedAt, t, locale)"
  >
    <div class="dashboard-health">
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
        <div class="d-flex align-center ga-3"><v-icon :icon="dashboardHealthIcon(item.id)" size="18" class="dashboard-health__icon" /><span>{{ t(item.labelKey) }}</span></div>
        <div class="d-flex align-center ga-2"><span :class="['status-dot', `status-dot--${dashboardAttentionTone(item.status)}`]" /><strong class="admin-tabular">{{ formatDashboardCount(item.value, locale) }}</strong></div>
      </component>
    </div>
  </AdminSection>
</template>

<style scoped>
/* Checks read as ledger rows between hairlines. */
.dashboard-health { border-block: 1px solid var(--mbc-line); }
.dashboard-health__row { display: flex; min-height: 48px; align-items: center; justify-content: space-between; gap: var(--mbc-space-lg); padding-inline: var(--mbc-space-xs); border-top: 1px solid var(--mbc-line); }
.dashboard-health__row:first-child { border-top: 0; }
.dashboard-health__button { width: 100%; color: inherit; background: transparent; font: inherit; cursor: pointer; transition: background-color var(--mbc-duration-fast) var(--mbc-ease-standard); }
.dashboard-health__button:focus-visible { outline: 2px solid var(--mbc-accent); outline-offset: 2px; }
.dashboard-health__icon { color: var(--mbc-text-2); }
.status-dot { width: 8px; height: 8px; border-radius: var(--mbc-radius-full); background: var(--mbc-text-3); }
.status-dot--success { background: var(--mbc-success); }
.status-dot--warning { background: var(--mbc-warning); }
.status-dot--danger { background: var(--mbc-danger); }
@media (hover: hover) {
  .dashboard-health__button:hover { background: var(--mbc-surface-hover); }
}
</style>
