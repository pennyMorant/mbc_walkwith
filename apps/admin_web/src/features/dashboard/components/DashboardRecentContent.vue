<script setup lang="ts">
import type { DashboardRecentContent } from "@mbc/api-contracts";
import { useI18n } from "@/core/i18n/i18n";
import AdminMobileRecord from "@/core/ui/AdminMobileRecord.vue";
import {
  dashboardRecentStatusLabel,
  formatDashboardTimestamp
} from "../dashboard_presenters";

defineProps<{ items: DashboardRecentContent[] }>();
defineEmits<{ open: [path: string] }>();
const { locale, t } = useI18n();

function timestamp(value: string) { return formatDashboardTimestamp(value, locale.value); }
function statusColor(status: string) {
  if (status === "published") return "success";
  if (status === "needs_review") return "warning";
  if (status === "failed") return "error";
  return "secondary";
}
</script>

<template>
  <v-card class="dashboard-panel overflow-hidden">
    <div class="dashboard-panel__header pa-5 pb-3">
      <div class="section-heading">{{ t("dashboard.recentContent") }}</div>
    </div>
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
        <tr v-for="item in items" :key="`${item.resourceType}:${item.id}`">
          <td>
            <strong>{{ item.title }}</strong>
            <div class="text-caption text-medium-emphasis">{{ t(`locale.${item.sourceLocale}`) }}</div>
          </td>
          <td class="text-no-wrap">{{ t(`dashboard.resource.${item.resourceType}`) }}</td>
          <td class="text-no-wrap">
            <v-chip size="small" variant="tonal" :color="statusColor(item.status)">
              <span class="dashboard-status-dot" aria-hidden="true" />
              {{ dashboardRecentStatusLabel(t, item) }}
            </v-chip>
          </td>
          <td class="admin-num text-medium-emphasis text-right text-no-wrap">{{ timestamp(item.updatedAt) }}</td>
          <td class="text-right">
            <v-btn icon="mdi-chevron-right" variant="text" size="small" :aria-label="t('common.go')" @click="$emit('open', item.path)" />
          </td>
        </tr>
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
          <v-chip size="small" variant="tonal" :color="statusColor(item.status)">
            <span class="dashboard-status-dot" aria-hidden="true" />
            {{ dashboardRecentStatusLabel(t, item) }}
          </v-chip>
        </template>
      </AdminMobileRecord>
    </div>
    <div v-else class="dashboard-empty pa-5 pt-3">{{ t("dashboard.noRecentContent") }}</div>
  </v-card>
</template>

<style scoped>
.dashboard-panel { border: 1px solid var(--admin-border-subtle); }
.dashboard-panel__header { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.dashboard-status-dot { display: inline-block; width: 6px; height: 6px; margin-right: 6px; border-radius: 999px; background: currentColor; }
.dashboard-recent-mobile__title { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dashboard-recent-mobile__meta { display: flex; min-width: 0; flex-wrap: wrap; gap: 4px; margin-top: 4px; color: rgb(var(--v-theme-on-surface-variant)); font-size: 12px; }
.dashboard-empty { min-height: 96px; color: rgb(var(--v-theme-on-surface-variant)); }
</style>
