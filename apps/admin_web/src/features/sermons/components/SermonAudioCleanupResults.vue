<script setup lang="ts">
import type { SermonAudioCleanupTask } from "@mbc/api-contracts";

import { formatAdminDateTime } from "@/core/i18n/date_time";
import { useI18n } from "@/core/i18n/i18n";
import {
  sermonCleanupSermonName,
  sermonCleanupStatusTone,
  sermonLabel
} from "../sermon_presenters";
import AdminRetryAlert from "@/core/ui/AdminRetryAlert.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";

const props = defineProps<{
  tasks: SermonAudioCleanupTask[];
  sermonTitles: ReadonlyMap<string, string>;
  canRetry: boolean;
  retryingTaskId: string | null;
  actionError: string;
  refreshError: string;
  isFetching: boolean;
}>();
defineEmits<{
  refresh: [];
  retry: [task: SermonAudioCleanupTask];
}>();

const { locale, t } = useI18n();

function sermonName(task: SermonAudioCleanupTask) {
  return sermonCleanupSermonName(task, props.sermonTitles, t);
}
</script>

<template>
  <v-progress-linear v-if="isFetching" indeterminate color="primary" />
  <AdminRetryAlert
    :message="refreshError"
    :retry-label="t('common.refresh')"
    class="ma-4"
    @retry="$emit('refresh')"
  />
  <v-alert v-if="actionError" type="error" variant="tonal" class="ma-4">
    {{ actionError }}
  </v-alert>

  <AdminResponsiveTable>
    <template #desktop>
  <v-table hover>
    <thead>
      <tr>
        <th>{{ t("Sermon") }}</th>
        <th>{{ t("Reason") }}</th>
        <th>{{ t("Status") }}</th>
        <th class="text-end">{{ t("Attempts") }}</th>
        <th>{{ t("Updated") }}</th>
        <th class="text-end">{{ t("common.actions") }}</th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="task in tasks" :key="task.id">
        <td class="task-sermon">{{ sermonName(task) }}</td>
        <td>
          <div>{{ sermonLabel(t, "cleanupReason", task.reason) }}</div>
          <div
            v-if="task.lastError"
            class="error-copy text-caption text-error mt-1"
          >
            {{ task.lastError }}
          </div>
        </td>
        <td>
          <AdminStatusBadge
            :label="sermonLabel(t, 'cleanupStatus', task.status)"
            :tone="sermonCleanupStatusTone(task.status)"
          />
        </td>
        <td class="admin-num">{{ task.attempts }}</td>
        <td class="text-no-wrap">
          {{ formatAdminDateTime(task.updatedAt, locale) }}
        </td>
        <td class="text-end">
          <v-btn
            v-if="task.status !== 'succeeded'"
            variant="outlined"
            size="small"
            prepend-icon="mdi-refresh"
            :disabled="!canRetry"
            :loading="retryingTaskId === task.id"
            @click="$emit('retry', task)"
          >
            {{ t("Retry") }}
          </v-btn>
          <span v-else class="cleanup-empty-value">—</span>
        </td>
      </tr>
    </tbody>
  </v-table>

    </template>
    <template #mobile>
  <div class="cleanup-mobile-list">
    <article v-for="task in tasks" :key="task.id" class="cleanup-mobile-task">
      <div class="cleanup-mobile-task__heading">
        <strong class="task-sermon font-weight-medium">{{ sermonName(task) }}</strong>
        <AdminStatusBadge
          :label="sermonLabel(t, 'cleanupStatus', task.status)"
          :tone="sermonCleanupStatusTone(task.status)"
        />
      </div>
      <span>{{ sermonLabel(t, "cleanupReason", task.reason) }}</span>
      <p v-if="task.lastError" class="error-copy text-caption text-error mb-0">
        {{ task.lastError }}
      </p>
      <div class="cleanup-mobile-task__meta text-caption text-medium-emphasis">
        <span>{{ t("Attempts") }}: {{ task.attempts }}</span>
        <span>{{ formatAdminDateTime(task.updatedAt, locale) }}</span>
      </div>
      <v-btn
        v-if="task.status !== 'succeeded'"
        variant="outlined"
        size="small"
        prepend-icon="mdi-refresh"
        :disabled="!canRetry"
        :loading="retryingTaskId === task.id"
        @click="$emit('retry', task)"
      >
        {{ t("Retry") }}
      </v-btn>
    </article>
  </div>
    </template>
  </AdminResponsiveTable>
</template>

<style scoped>
.task-sermon {
  max-width: 240px;
  overflow-wrap: anywhere;
}

.cleanup-empty-value {
  color: var(--mbc-text-3);
}

.error-copy {
  max-width: 360px;
  overflow-wrap: anywhere;
}

.cleanup-mobile-task {
  display: flex;
  min-width: 0;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--mbc-space-sm);
  border-top: 1px solid var(--mbc-line);
  padding: var(--mbc-space-lg);
}

.cleanup-mobile-task:first-child {
  border-top: 0;
}

.cleanup-mobile-task__heading,
.cleanup-mobile-task__meta {
  display: flex;
  width: 100%;
  min-width: 0;
  align-items: center;
  justify-content: space-between;
  gap: var(--mbc-space-md);
}

.cleanup-mobile-task__heading .task-sermon {
  flex: 1;
}

.cleanup-mobile-task__meta {
  flex-wrap: wrap;
}
</style>
