<script setup lang="ts">
import type {
  SermonAudioCleanupStatus,
  SermonAudioCleanupTask
} from "@mbc/api-contracts";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, ref } from "vue";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import {
  listAdminSermonAudioCleanups,
  retryAdminSermonAudioCleanup
} from "@/core/api/sermons";
import { useAdminAuthStore } from "@/core/auth/auth_store";
import { useI18n } from "@/core/i18n/i18n";
import {
  nextAdminListCursor,
  useAdminListPages
} from "@/core/query/use_admin_list_pages";
import { useSermonNames } from "@/core/query/use_admin_name_options";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
import AdminLoadMore from "@/core/ui/AdminLoadMore.vue";
import AdminSection from "@/core/ui/AdminSection.vue";
import AdminShownCount from "@/core/ui/AdminShownCount.vue";
import { useTaskFold } from "@/core/ui/use_task_fold";
import { sermonCleanupStatusFilterItems } from "../sermon_presenters";
import SermonAudioCleanupResults from "./SermonAudioCleanupResults.vue";

const cleanupQueryKey = ["admin-sermon-audio-cleanups"];

const authStore = useAdminAuthStore();
const queryClient = useQueryClient();
const { t } = useI18n();
const status = ref<SermonAudioCleanupStatus | "">("failed");
const retryingTaskId = ref<string | null>(null);
const canRead = computed(() => authStore.can("sermons:read"));
const canRetry = computed(() => authStore.can("sermons:update"));
const statusItems = computed(() => sermonCleanupStatusFilterItems(t));

const cleanupQuery = useInfiniteQuery({
  queryKey: [...cleanupQueryKey, status],
  enabled: canRead,
  initialPageParam: null as string | null,
  queryFn: ({ pageParam }) =>
    listAdminSermonAudioCleanups({
      status: status.value,
      ...(pageParam ? { cursor: pageParam } : {}),
      limit: 50
    }),
  getNextPageParam: nextAdminListCursor
});

const retryMutation = useMutation({
  mutationFn: retryAdminSermonAudioCleanup,
  onSuccess: async () => {
    await queryClient.invalidateQueries({ queryKey: cleanupQueryKey });
  }
});

const { items: tasks, hasMore, loadingMore, loadMore } =
  useAdminListPages(cleanupQuery);
// Tasks name their sermon only by id.
const sermonTitles = useSermonNames(canRead, () =>
  tasks.value.map((task) => task.sermonId)
);
const actionError = computed(() =>
  formatApiErrorMessage(retryMutation.error.value, t)
);
const queryError = computed(() =>
  cleanupQuery.error.value
    ? formatApiErrorMessage(cleanupQuery.error.value, t)
    : ""
);
const open = useTaskFold(() => tasks.value.length > 0 || queryError.value !== "");
// Folded by hand, the heading must not deny tasks the list still holds.
const noneFailed = computed(
  () =>
    !open.value &&
    cleanupQuery.isSuccess.value &&
    status.value === "failed" &&
    tasks.value.length === 0
);

async function retryTask(task: SermonAudioCleanupTask) {
  if (!canRetry.value || retryMutation.isPending.value) {
    return;
  }
  retryingTaskId.value = task.id;
  try {
    await retryMutation.mutateAsync(task.id);
  } finally {
    retryingTaskId.value = null;
  }
}

</script>

<template>
  <AdminSection
    v-if="canRead"
    :title="t('sermons.audioCleanupTitle')"
    :description="t(noneFailed ? 'tasks.noneFailed' : 'sermons.audioCleanupSubtitle')"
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
      <!-- The list opens on failed tasks, so only another choice reads as set. -->
      <div class="cleanup-toolbar pa-4">
        <AdminFilterSelect
          v-model="status"
          :items="statusItems"
          :label="t('Status')"
          :set="status !== 'failed'"
          class="cleanup-toolbar__status"
        />
        <div class="cleanup-toolbar__end">
          <AdminShownCount :count="tasks.length" :more="hasMore" />
          <!-- The page header refreshes the library; this refreshes the tasks. -->
          <v-btn
            class="cleanup-toolbar__refresh"
            icon="mdi-refresh"
            variant="text"
            size="small"
            :aria-label="t('common.refresh')"
            :title="t('common.refresh')"
            :loading="cleanupQuery.isFetching.value"
            @click="cleanupQuery.refetch()"
          />
        </div>
      </div>

      <v-divider />
      <AdminDataState
        :pending="cleanupQuery.isPending.value"
        :error-message="tasks.length === 0 ? queryError : ''"
        :empty="!cleanupQuery.isPending.value && tasks.length === 0"
        :empty-title="t('sermons.audioCleanupEmpty')"
        :retry-label="t('common.refresh')"
        @retry="cleanupQuery.refetch()"
      >
        <SermonAudioCleanupResults
          :tasks="tasks"
          :sermon-titles="sermonTitles"
          :can-retry="canRetry"
          :retrying-task-id="retryingTaskId"
          :action-error="retryMutation.error.value ? actionError : ''"
          :refresh-error="tasks.length > 0 ? queryError : ''"
          :is-fetching="cleanupQuery.isFetching.value"
          @refresh="cleanupQuery.refetch()"
          @retry="retryTask"
        />
      </AdminDataState>
      <AdminLoadMore :more="hasMore" :loading="loadingMore" @load="loadMore" />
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

.cleanup-toolbar__end {
  display: flex;
  align-items: center;
  gap: var(--mbc-space-sm);
}

.cleanup-toolbar__refresh {
  color: var(--mbc-text-2);
}

.cleanup-toolbar__status {
  min-width: 150px;
  max-width: 240px;
  flex: 1 1 160px;
}
</style>
