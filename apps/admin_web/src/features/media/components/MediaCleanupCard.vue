<script setup lang="ts">
import type { MediaCleanupStatus, MediaCleanupTask } from "@mbc/api-contracts";
import { computed } from "vue";

import { formatAdminDateTime } from "@/core/i18n/date_time";
import { useI18n } from "@/core/i18n/i18n";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
import AdminLoadMore from "@/core/ui/AdminLoadMore.vue";
import AdminRefreshAlert from "@/core/ui/AdminRefreshAlert.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import AdminSection from "@/core/ui/AdminSection.vue";
import AdminShownCount from "@/core/ui/AdminShownCount.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import { useTaskFold } from "@/core/ui/use_task_fold";

import {
  mediaCleanupStatusTone,
  mediaLabel,
  mediaLabelItems
} from "../media_presenters";

const status = defineModel<MediaCleanupStatus | "">("status", {
  required: true
});
const props = defineProps<{
  hasMore: boolean;
  loadingMore: boolean;
  tasks: MediaCleanupTask[];
  canRead: boolean;
  canRetry: boolean;
  pending: boolean;
  fetching: boolean;
  errorMessage: string;
  refreshErrorMessage: string;
  retryErrorMessage: string;
  retryingTaskId: string | null;
}>();
const emit = defineEmits<{
  loadMore: [];
  retryQuery: [];
  retryTask: [task: MediaCleanupTask];
}>();
const statuses = ["", "failed", "pending", "succeeded"] as const;
const { locale, t } = useI18n();
const hasError = computed(() => props.errorMessage !== "" || props.refreshErrorMessage !== "");
const open = useTaskFold(() => props.tasks.length > 0 || hasError.value);
// Folded by hand, the heading must not deny tasks the list still holds.
const noneFailed = computed(
  () =>
    !open.value &&
    !props.pending &&
    !hasError.value &&
    status.value === "failed" &&
    props.tasks.length === 0
);
</script>

<template>
  <AdminSection
    v-if="canRead"
    :title="t('media.cleanupTitle')"
    :description="t(noneFailed ? 'tasks.noneFailed' : 'media.cleanupSubtitle')"
  >
    <!-- One button both ways, so the keyboard keeps its place. -->
    <template #actions>
      <v-btn
        variant="text"
        :append-icon="open ? 'mdi-chevron-up' : 'mdi-chevron-down'"
        :aria-expanded="open ? 'true' : 'false'"
        @click="open = !open"
      >
        {{ t(open ? "tasks.hide" : "tasks.view") }}
      </v-btn>
    </template>
    <v-card v-if="open">
      <div class="cleanup-toolbar pa-4">
        <!-- The list opens on failed tasks; only another choice reads as set. -->
        <AdminFilterSelect
          v-model="status"
          class="cleanup-toolbar__status"
          :items="mediaLabelItems(t, 'cleanupStatus', statuses)"
          :label="t('Status')"
          :set="status !== 'failed'"
        />
        <div class="cleanup-toolbar__end">
          <AdminShownCount :count="tasks.length" :more="hasMore" />
          <v-btn
            class="cleanup-quiet"
            icon="mdi-refresh"
            size="small"
            variant="text"
            :aria-label="t('common.refresh')"
            :title="t('common.refresh')"
            :disabled="fetching"
            @click="emit('retryQuery')"
          />
        </div>
      </div>
      <v-divider />
      <v-alert
        v-if="retryErrorMessage"
        type="error"
        variant="tonal"
        class="ma-4 mb-0"
      >
        {{ retryErrorMessage }}
      </v-alert>
      <AdminRefreshAlert
        class="ma-4 mb-0"
        :message="refreshErrorMessage"
        :retry-label="t('common.refresh')"
        @retry="emit('retryQuery')"
      />
      <AdminDataState
        :pending="pending"
        :error-message="errorMessage"
        :empty="tasks.length === 0"
        :empty-title="t('media.cleanupEmpty')"
        empty-icon="mdi-delete-sweep-outline"
        :retry-label="t('common.refresh')"
        @retry="emit('retryQuery')"
      >
        <AdminResponsiveTable>
          <template #desktop>
            <v-table hover>
              <thead>
                <tr>
                  <th>{{ t("media.asset") }}</th>
                  <th>{{ t("Reason") }}</th>
                  <th>{{ t("Status") }}</th>
                  <th class="text-end">{{ t("Attempts") }}</th>
                  <th>{{ t("Updated") }}</th>
                  <th class="text-end">{{ t("common.actions") }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="task in tasks" :key="task.id">
                  <td class="task-id">
                    <span class="task-id__code">{{ task.mediaAssetId }}</span>
                    <div v-if="task.lastError" class="task-id__error text-error mt-1">
                      {{ task.lastError }}
                    </div>
                  </td>
                  <td>{{ mediaLabel(t, 'cleanupReason', task.reason) }}</td>
                  <td>
                    <AdminStatusBadge
                      :label="mediaLabel(t, 'cleanupStatus', task.status)"
                      :tone="mediaCleanupStatusTone(task.status)"
                    />
                  </td>
                  <td class="admin-num">{{ task.attempts }}</td>
                  <td class="admin-tabular text-no-wrap">
                    {{ formatAdminDateTime(task.updatedAt, locale) }}
                  </td>
                  <td class="text-end">
                    <v-btn
                      v-if="task.retryable"
                      variant="outlined"
                      size="small"
                      prepend-icon="mdi-refresh"
                      :disabled="!canRetry || retryingTaskId !== null"
                      :loading="retryingTaskId === task.id"
                      @click="emit('retryTask', task)"
                    >
                      {{ t("Retry") }}
                    </v-btn>
                    <span v-else class="cleanup-empty">—</span>
                  </td>
                </tr>
              </tbody>
            </v-table>
          </template>
          <template #mobile>
            <div>
              <div v-for="task in tasks" :key="task.id" class="cleanup-record">
                <div class="min-width-0">
                  <div class="task-id task-id__code">
                    {{ task.mediaAssetId }}
                  </div>
                  <div class="cleanup-record__meta mt-1">
                    {{ mediaLabel(t, 'cleanupReason', task.reason) }} · {{ task.attempts }} ·
                    {{ formatAdminDateTime(task.updatedAt, locale) }}
                  </div>
                  <div v-if="task.lastError" class="task-id__error text-error mt-1">
                    {{ task.lastError }}
                  </div>
                </div>
                <div class="d-flex flex-column align-end ga-2">
                  <AdminStatusBadge
                    :label="mediaLabel(t, 'cleanupStatus', task.status)"
                    :tone="mediaCleanupStatusTone(task.status)"
                  />
                  <v-btn
                    v-if="task.retryable"
                    class="cleanup-quiet"
                    icon="mdi-refresh"
                    size="small"
                    variant="text"
                    :aria-label="t('Retry')"
                    :title="t('Retry')"
                    :disabled="!canRetry || retryingTaskId !== null"
                    :loading="retryingTaskId === task.id"
                    @click="emit('retryTask', task)"
                  />
                </div>
              </div>
            </div>
          </template>
        </AdminResponsiveTable>
      </AdminDataState>
      <AdminLoadMore
        :more="hasMore"
        :loading="loadingMore"
        @load="emit('loadMore')"
      />
    </v-card>
  </AdminSection>
</template>

<style scoped>
.cleanup-toolbar {
  display: flex;
  min-width: 0;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--mbc-space-sm);
}

.cleanup-toolbar__status {
  min-width: 150px;
  max-width: 240px;
  flex: 1 1 160px;
}

.cleanup-toolbar__end {
  display: flex;
  align-items: center;
  gap: var(--mbc-space-sm);
}

.cleanup-quiet {
  color: var(--mbc-text-2);
}

.cleanup-empty {
  color: var(--mbc-text-3);
}

.task-id {
  max-width: 360px;
  overflow-wrap: anywhere;
}

.task-id__code {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
}

.task-id__error {
  font-size: var(--mbc-size-caption);
}

.cleanup-record {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: var(--mbc-space-md);
  border-top: 1px solid var(--mbc-line);
  padding: var(--mbc-space-md) var(--mbc-space-lg);
}

.cleanup-record__meta {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
}
</style>
