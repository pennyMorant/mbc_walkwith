<script setup lang="ts">
import type { AdminPermission } from "@mbc/api-contracts";
import { useQuery } from "@tanstack/vue-query";
import { computed } from "vue";
import { useRouter } from "vue-router";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import { getAdminDashboard } from "@/core/api/dashboard";
import { useAdminAuthStore } from "@/core/auth/auth_store";
import { adminCreatePath } from "@/core/navigation/use_admin_create_deep_link";
import { useI18n } from "@/core/i18n/i18n";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminPageHeader from "@/core/ui/AdminPageHeader.vue";
import AdminRefreshButton from "@/core/ui/AdminRefreshButton.vue";
import DashboardActionQueue from "../components/DashboardActionQueue.vue";
import DashboardMetricGrid from "../components/DashboardMetricGrid.vue";
import DashboardQuickActions, { type DashboardQuickAction } from "../components/DashboardQuickActions.vue";
import DashboardRecentContent from "../components/DashboardRecentContent.vue";
import DashboardSnapshotNotice from "../components/DashboardSnapshotNotice.vue";
import {
  dashboardGreetingKey,
  dashboardTotals,
  formatDashboardToday
} from "../dashboard_presenters";

const router = useRouter();
const authStore = useAdminAuthStore();
const { locale, t } = useI18n();
const dashboardQuery = useQuery({ queryKey: ["admin-dashboard"], queryFn: getAdminDashboard });

// New life post is the header's primary action, so it is not repeated here.
// Prayers to review are in today's work. A "New ..." row opens that page's
// create drawer.
const quickActionDefinitions: Array<DashboardQuickAction & { permission: AdminPermission }> = [
  { titleKey: "dashboard.action.sermon", icon: "mdi-microphone-outline", path: adminCreatePath("/sermons"), permission: "sermons:create" },
  { titleKey: "dashboard.action.member", icon: "mdi-account-plus-outline", path: adminCreatePath("/members"), permission: "users:manage" }
];
const quickActions = computed(() => quickActionDefinitions.filter((action) => authStore.can(action.permission)));
const initialErrorMessage = computed(() =>
  dashboardQuery.error.value && dashboardQuery.data.value === undefined
    ? formatApiErrorMessage(dashboardQuery.error.value, t)
    : ""
);
const refreshErrorMessage = computed(() =>
  dashboardQuery.error.value && dashboardQuery.data.value !== undefined
    ? formatApiErrorMessage(dashboardQuery.error.value, t)
    : ""
);
// Today's work comes first; the totals leave out what it already lists.
const totals = computed(() => {
  const dashboard = dashboardQuery.data.value;
  return dashboard ? dashboardTotals(dashboard.metrics, dashboard.actionItems) : [];
});
const greeting = computed(() => t(dashboardGreetingKey(new Date().getHours())));
const today = computed(() => formatDashboardToday(new Date(), locale.value));
async function open(path: string) { await router.push(path); }
</script>

<template>
  <div class="dashboard-page">
    <AdminPageHeader :title="greeting" :subtitle="today">
      <template #actions>
        <AdminRefreshButton
          :label="t('common.refresh')"
          :loading="dashboardQuery.isFetching.value"
          @refresh="dashboardQuery.refetch()"
        />
        <v-btn
          v-if="authStore.can('life_posts:update')"
          color="primary"
          prepend-icon="mdi-pencil-outline"
          @click="open(adminCreatePath('/life-posts'))"
        >
          {{ t("dashboard.newLifePost") }}
        </v-btn>
      </template>
    </AdminPageHeader>

    <div class="dashboard-page__body">
      <AdminDataState
        :pending="dashboardQuery.isPending.value && !dashboardQuery.data.value"
        :error-message="initialErrorMessage"
        :empty="false"
        empty-title=""
        :retry-label="t('common.refresh')"
        @retry="dashboardQuery.refetch()"
      >
        <div v-if="dashboardQuery.data.value" class="dashboard-page__sections">
          <DashboardSnapshotNotice
            :snapshot="dashboardQuery.data.value.snapshot"
            :refresh-error-message="refreshErrorMessage"
            :fetching="dashboardQuery.isFetching.value"
            @retry="dashboardQuery.refetch()"
          />

          <DashboardActionQueue :items="dashboardQuery.data.value.actionItems" @open="open" />
          <DashboardMetricGrid :metrics="totals" />
          <!-- Each column keeps its own height, so a short recent list does
               not stretch to the right column's. -->
          <div
            :class="[
              'dashboard-page__columns',
              { 'dashboard-page__columns--single': quickActions.length === 0 }
            ]"
          >
            <DashboardRecentContent :items="dashboardQuery.data.value.recentContent" @open="open" />
            <DashboardQuickActions
              v-if="quickActions.length > 0"
              class="dashboard-page__aside"
              :actions="quickActions"
              @open="open"
            />
          </div>
        </div>
      </AdminDataState>
    </div>
  </div>
</template>

<style scoped>
.dashboard-page { max-width: 1540px; margin: 0 auto; }
.dashboard-page__body { margin-top: var(--mbc-space-xl); }
/* Today's work, the totals and the columns are kept apart by space. */
.dashboard-page__sections { display: flex; flex-direction: column; gap: var(--mbc-space-2xl); }
.dashboard-page__columns { display: grid; grid-template-columns: minmax(0, 2fr) minmax(280px, 1fr); align-items: start; gap: var(--mbc-space-2xl); }
/* An admin without quick actions reads the recent list at full width. */
.dashboard-page__columns--single { grid-template-columns: minmax(0, 1fr); }
.dashboard-page__aside { min-width: 0; }
/* Beside or below the list, the grid keeps them apart, not the section. */
.dashboard-page__columns > .admin-section.dashboard-page__aside { margin-top: 0; }
@media (max-width: 1279px) {
  .dashboard-page__columns { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 599px) {
  .dashboard-page__body { margin-top: var(--mbc-space-lg); }
  .dashboard-page__sections,
  .dashboard-page__columns { gap: var(--mbc-space-xl); }
}
</style>
