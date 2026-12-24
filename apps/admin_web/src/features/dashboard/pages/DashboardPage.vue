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
import DashboardHeader from "../components/DashboardHeader.vue";
import DashboardActionQueue from "../components/DashboardActionQueue.vue";
import DashboardMetricGrid from "../components/DashboardMetricGrid.vue";
import DashboardQuickActions, { type DashboardQuickAction } from "../components/DashboardQuickActions.vue";
import DashboardRecentContent from "../components/DashboardRecentContent.vue";
import DashboardSnapshotNotice from "../components/DashboardSnapshotNotice.vue";
import DashboardSystemHealth from "../components/DashboardSystemHealth.vue";
import { dashboardTotals } from "../dashboard_presenters";

const router = useRouter();
const authStore = useAdminAuthStore();
const { t } = useI18n();
const dashboardQuery = useQuery({ queryKey: ["admin-dashboard"], queryFn: getAdminDashboard });

// New life post is the header's primary action, so it is not repeated here.
// A "New ..." tile opens that page's create drawer.
const quickActionDefinitions: Array<DashboardQuickAction & { permission: AdminPermission }> = [
  { titleKey: "dashboard.action.sermon", icon: "mdi-microphone-outline", path: adminCreatePath("/sermons"), permission: "sermons:create" },
  { titleKey: "dashboard.action.member", icon: "mdi-account-plus-outline", path: "/members", permission: "users:manage" },
  { titleKey: "dashboard.action.prayer", icon: "mdi-hands-pray", path: "/prayer", permission: "prayer:moderate" }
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
async function open(path: string) { await router.push(path); }
</script>

<template>
  <div class="dashboard-page">
    <DashboardHeader
      :fetching="dashboardQuery.isFetching.value"
      :can-create="authStore.can('life_posts:update')"
      @refresh="dashboardQuery.refetch()"
      @create="open(adminCreatePath('/life-posts'))"
    />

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
          <v-row dense align="start">
            <v-col cols="12" lg="8">
              <DashboardRecentContent :items="dashboardQuery.data.value.recentContent" @open="open" />
            </v-col>
            <v-col cols="12" lg="4">
              <div class="d-flex flex-column ga-3">
                <DashboardSystemHealth :health="dashboardQuery.data.value.health" :snapshot="dashboardQuery.data.value.snapshot" @open="open" />
                <DashboardQuickActions v-if="quickActions.length > 0" :actions="quickActions" @open="open" />
              </div>
            </v-col>
          </v-row>
        </div>
      </AdminDataState>
    </div>
  </div>
</template>

<style scoped>
.dashboard-page { max-width: 1540px; margin: 0 auto; }
.dashboard-page__body { margin-top: 24px; }
.dashboard-page__sections { display: flex; flex-direction: column; gap: 24px; }
@media (max-width: 599px) {
  .dashboard-page__body { margin-top: 16px; }
  .dashboard-page__sections { gap: 16px; }
}
</style>
