<script setup lang="ts">
import type { DashboardRecentContent } from "@mbc/api-contracts";
import { useI18n } from "@/core/i18n/i18n";
import AdminMobileRecord from "@/core/ui/AdminMobileRecord.vue";
import AdminSection from "@/core/ui/AdminSection.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import AdminTableActionRow from "@/core/ui/AdminTableActionRow.vue";
import {
  dashboardRecentStatusLabel,
  dashboardRecentStatusTone,
  formatDashboardTimestamp
} from "../dashboard_presenters";

defineProps<{ items: DashboardRecentContent[] }>();
defineEmits<{ open: [path: string] }>();
const { locale, t } = useI18n();

function timestamp(value: string) { return formatDashboardTimestamp(value, locale.value); }
</script>

<template>
  <AdminSection :title="t('dashboard.recentContent')">
    <v-table v-if="items.length > 0" class="dashboard-recent d-none d-md-block" hover>
      <thead>
        <tr>
          <th>{{ t("dashboard.column.title") }}</th>
          <th>{{ t("dashboard.column.type") }}</th>
          <th>{{ t("dashboard.column.status") }}</th>
          <th class="text-right">{{ t("dashboard.column.updated") }}</th>
          <th />
        </tr>
      </thead>
      <tbody>
        <AdminTableActionRow
          v-for="item in items"
          :key="`${item.resourceType}:${item.id}`"
          @activate="$emit('open', item.path)"
        >
          <td>
            <div class="dashboard-recent__title">{{ item.title }}</div>
            <div class="dashboard-recent__meta">{{ t(`locale.${item.sourceLocale}`) }}</div>
          </td>
          <td class="text-no-wrap">{{ t(`dashboard.resource.${item.resourceType}`) }}</td>
          <td class="text-no-wrap">
            <AdminStatusBadge
              :label="dashboardRecentStatusLabel(t, item)"
              :tone="dashboardRecentStatusTone(item.status)"
            />
          </td>
          <td class="admin-num text-medium-emphasis text-right text-no-wrap">{{ timestamp(item.updatedAt) }}</td>
          <td class="dashboard-recent__chevron">
            <v-icon icon="mdi-chevron-right" size="16" aria-hidden="true" />
          </td>
        </AdminTableActionRow>
      </tbody>
    </v-table>
    <div v-if="items.length > 0" class="dashboard-recent-mobile d-md-none">
      <AdminMobileRecord
        v-for="item in items"
        :key="`${item.resourceType}:${item.id}`"
        @activate="$emit('open', item.path)"
      >
        <strong class="dashboard-recent-mobile__title">{{ item.title }}</strong>
        <div class="dashboard-recent-mobile__meta">
          <span>{{ t(`dashboard.resource.${item.resourceType}`) }}</span>
          <span aria-hidden="true">&middot;</span>
          <span>{{ t(`locale.${item.sourceLocale}`) }}</span>
          <span aria-hidden="true">&middot;</span>
          <span class="admin-tabular">{{ timestamp(item.updatedAt) }}</span>
        </div>
        <template #trailing>
          <div>
            <AdminStatusBadge
              :label="dashboardRecentStatusLabel(t, item)"
              :tone="dashboardRecentStatusTone(item.status)"
            />
          </div>
        </template>
      </AdminMobileRecord>
    </div>
    <div v-else class="dashboard-empty">{{ t("dashboard.noRecentContent") }}</div>
  </AdminSection>
</template>

<style scoped>
/* An unframed ledger: the table's own hairlines, no card around it. */
.dashboard-recent { border-bottom: 1px solid var(--mbc-line); }
.dashboard-recent__title { font-weight: 500; }
.dashboard-recent__chevron { width: 40px; color: var(--mbc-text-3); text-align: end; }
.dashboard-recent__meta { color: var(--mbc-text-2); font-size: var(--mbc-size-caption); line-height: var(--mbc-leading-caption); }
.dashboard-recent-mobile { border-block: 1px solid var(--mbc-line); }
.dashboard-recent-mobile__title { display: block; overflow: hidden; font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }
.dashboard-recent-mobile__meta { display: flex; min-width: 0; flex-wrap: wrap; gap: var(--mbc-space-xs); margin-top: var(--mbc-space-xs); color: var(--mbc-text-2); font-size: var(--mbc-size-caption); }
.dashboard-empty { padding-block: var(--mbc-space-lg); color: var(--mbc-text-2); }
</style>
