<script setup lang="ts">
import type { AiUsageRecord } from "@mbc/api-contracts";

import { formatAdminShortDateTime } from "@/core/i18n/date_time";
import { useI18n } from "@/core/i18n/i18n";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";

import { aiLabel, aiUsageStatusTone, formatAiUsageTimestamp } from "../ai_management_presenters";

defineProps<{ records: AiUsageRecord[] }>();
const { locale, t } = useI18n();

function timestamp(value: string) {
  return formatAiUsageTimestamp(value, locale.value);
}

function shortTimestamp(value: string) {
  return formatAdminShortDateTime(value, locale.value);
}
</script>

<template>
  <v-card>
    <AdminPanelHeader class="px-4 pt-4 pb-4" :title="t('ai.usage')" />
    <v-divider />

    <AdminDataState
      :pending="false"
      error-message=""
      :empty="records.length === 0"
      :empty-title="t('ai.noUsage')"
      empty-icon="mdi-chart-timeline-variant"
    >
      <AdminResponsiveTable>
        <template #desktop>
          <v-table hover>
            <thead>
              <tr>
                <th>{{ t("ai.task") }}</th>
                <th>{{ t("ai.provider") }}</th>
                <th>{{ t("ai.model") }}</th>
                <th class="text-right">{{ t("ai.inputTokens") }}</th>
                <th class="text-right">{{ t("ai.outputTokens") }}</th>
                <th class="text-right">{{ t("ai.totalTokens") }}</th>
                <th>{{ t("ai.status") }}</th>
                <th>{{ t("ai.time") }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="record in records" :key="record.id">
                <td class="font-weight-medium">{{ aiLabel(t, 'task', record.task) }}</td>
                <td :class="{ 'ai-usage__empty': !record.provider }">{{ record.provider ?? "—" }}</td>
                <td :class="{ 'ai-usage__empty': !record.model }">{{ record.model ?? "—" }}</td>
                <td class="admin-num" :class="{ 'ai-usage__empty': record.inputTokens == null }">
                  {{ record.inputTokens ?? "—" }}
                </td>
                <td class="admin-num" :class="{ 'ai-usage__empty': record.outputTokens == null }">
                  {{ record.outputTokens ?? "—" }}
                </td>
                <td
                  class="admin-num font-weight-medium"
                  :class="{ 'ai-usage__empty': record.totalTokens == null }"
                >
                  {{ record.totalTokens ?? "—" }}
                </td>
                <td>
                  <AdminStatusBadge :label="aiLabel(t, 'usageStatus', record.status)" :tone="aiUsageStatusTone(record.status)" />
                </td>
                <td class="text-no-wrap" :title="timestamp(record.createdAt)">
                  {{ shortTimestamp(record.createdAt) }}
                </td>
              </tr>
            </tbody>
          </v-table>
        </template>
        <template #mobile>
          <div v-for="record in records" :key="record.id" class="ai-usage-record">
            <div class="ai-usage-record__main">
              <strong>{{ aiLabel(t, 'task', record.task) }}</strong>
              <span>{{ shortTimestamp(record.createdAt) }}</span>
            </div>
            <AdminStatusBadge :label="aiLabel(t, 'usageStatus', record.status)" :tone="aiUsageStatusTone(record.status)" />
            <div class="ai-usage-record__meta">
              <span>{{ record.provider ?? "—" }} / {{ record.model ?? "—" }}</span>
              <span>{{ t("ai.totalTokens") }}: {{ record.totalTokens ?? "—" }}</span>
            </div>
          </div>
        </template>
      </AdminResponsiveTable>
    </AdminDataState>
  </v-card>
</template>

<style scoped>
.ai-usage__empty {
  color: var(--mbc-text-3);
}

/* Phone: one record per request, a hairline between them. */
.ai-usage-record {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--mbc-space-sm) var(--mbc-space-md);
  padding: var(--mbc-space-md) var(--mbc-space-lg);
}

.ai-usage-record + .ai-usage-record {
  border-top: 1px solid var(--mbc-line);
}

.ai-usage-record__main {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 2px;
}

.ai-usage-record__main strong {
  font-size: var(--mbc-size-table);
  line-height: var(--mbc-leading-table);
  font-weight: 500;
}

.ai-usage-record__main span,
.ai-usage-record__meta {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
}

.ai-usage-record__meta {
  display: flex;
  min-width: 0;
  grid-column: 1 / -1;
  flex-direction: column;
  gap: 2px;
}
</style>
