<script setup lang="ts">
import AdminCopyButton from "@/core/ui/AdminCopyButton.vue";
import AdminDrawerHeader from "@/core/ui/AdminDrawerHeader.vue";
import AdminPageHeader from "@/core/ui/AdminPageHeader.vue";
import AdminRefreshButton from "@/core/ui/AdminRefreshButton.vue";
import AdminResponsiveDrawer from "@/core/ui/AdminResponsiveDrawer.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";

import JobFailureDiagnostics from "../components/JobFailureDiagnostics.vue";
import JobPipelineReadinessCard from "../components/JobPipelineReadinessCard.vue";
import JobQueueCard from "../components/JobQueueCard.vue";
import JobStatsWorkspace from "../components/JobStatsWorkspace.vue";
import { useJobsPageController } from "../composables/use_jobs_page_controller";
import {
  jobResourceLabel,
  jobStatusLabel,
  jobStatusTone,
  jobTypeLabel
} from "../job_presenters";

const {
  canCancelSelected,
  canManage,
  canMarkSucceeded,
  drawer,
  filters,
  isCancelPending,
  isJobCommandPending,
  isMarkSucceededPending,
  isRefreshing,
  jobStatuses,
  jobs,
  jobsErrorMessage,
  jobsQuery,
  jobTypes,
  canPickSermon,
  nextCursor,
  pipelineStatusErrorMessage,
  pipelineStatusQuery,
  selectedJob,
  selectedJobActionErrorMessage,
  statsErrorMessage,
  statsQuery,
  t,
  jobFilterState,
  cancelSelectedJob,
  formatJobDateTime,
  jobAgeLabel,
  loadMore,
  markSelectedJobSucceeded,
  openJob,
  refreshAll,
  refreshJobs,
  refreshPipelineStatus,
  refreshStats
} = useJobsPageController();
</script>

<template>
  <div>
    <AdminPageHeader :title="t('System diagnostics')" :subtitle="t('jobs.subtitle')">
      <template #actions>
        <AdminRefreshButton
          :label="t('common.refresh')"
          :loading="isRefreshing"
          @refresh="refreshAll"
        />
      </template>
    </AdminPageHeader>

    <JobPipelineReadinessCard
      :status="pipelineStatusQuery.data.value"
      :pending="pipelineStatusQuery.isPending.value"
      :fetching="pipelineStatusQuery.isFetching.value"
      :error-message="pipelineStatusErrorMessage"
      @retry="refreshPipelineStatus"
    />

    <JobStatsWorkspace
      :stats="statsQuery.data.value"
      :pending="statsQuery.isPending.value"
      :fetching="statsQuery.isFetching.value"
      :error-message="statsErrorMessage"
      :job-age-label="jobAgeLabel"
      @retry="refreshStats"
      @open-job="openJob"
    />

    <JobQueueCard
      class="mt-8"
      :filters="filters"
      :job-statuses="jobStatuses"
      :job-types="jobTypes"
      :can-pick-sermon="canPickSermon"
      :jobs="jobs"
      :next-cursor="nextCursor"
      :is-pending="jobsQuery.isPending.value"
      :is-fetching="jobsQuery.isFetching.value"
      :error-message="jobsErrorMessage"
      :filter-state="jobFilterState"
      @retry="refreshJobs"
      @load-more="loadMore"
      @open-job="openJob"
    />

    <AdminResponsiveDrawer v-model="drawer" :desktop-width="560">
      <div v-if="selectedJob" class="pa-5">
        <AdminDrawerHeader
          :title="jobTypeLabel(t, selectedJob.type)"
          :subtitle="selectedJob.id"
          :close-label="t('common.close')"
          @close="drawer = false"
        >
          <template #meta>
            <div class="d-flex align-center ga-1">
              <AdminStatusBadge
                :label="jobStatusLabel(t, selectedJob.status)"
                :tone="jobStatusTone(selectedJob.status)"
              />
              <AdminCopyButton :value="selectedJob.id" :label="t('action.copy')" />
            </div>
          </template>
        </AdminDrawerHeader>

        <v-list density="compact" class="detail-list mt-4">
          <v-list-item :title="t('Resource')" :subtitle="jobResourceLabel(t, selectedJob)">
            <template v-if="selectedJob.resourceId" #append>
              <AdminCopyButton :value="selectedJob.resourceId" :label="t('action.copy')" />
            </template>
          </v-list-item>
          <v-list-item
            :title="t('Available')"
            :subtitle="formatJobDateTime(selectedJob.availableAt)"
          />
          <v-list-item
            :title="t('Started')"
            :subtitle="formatJobDateTime(selectedJob.startedAt)"
          />
          <v-list-item
            :title="t('Finished')"
            :subtitle="formatJobDateTime(selectedJob.finishedAt)"
          />
        </v-list>

        <JobFailureDiagnostics :job="selectedJob" />

        <v-alert
          v-if="selectedJobActionErrorMessage"
          type="error"
          variant="tonal"
          class="mt-5"
        >
          {{ selectedJobActionErrorMessage }}
        </v-alert>

        <div v-if="canManage" class="d-flex flex-wrap ga-2 mt-5">
          <v-btn
            variant="outlined"
            prepend-icon="mdi-check"
            :disabled="
              !canMarkSucceeded || isJobCommandPending
            "
            :loading="isMarkSucceededPending"
            @click="markSelectedJobSucceeded"
          >
            {{ t("Mark succeeded") }}
          </v-btn>
          <v-btn
            color="error"
            variant="outlined"
            prepend-icon="mdi-cancel"
            :disabled="!canCancelSelected || isJobCommandPending"
            :loading="isCancelPending"
            @click="cancelSelectedJob"
          >
            {{ t("Cancel") }}
          </v-btn>
        </div>

        <div class="d-flex align-center justify-space-between mt-8">
          <h3 class="detail-heading">{{ t("Payload") }}</h3>
          <AdminCopyButton
            :value="JSON.stringify(selectedJob.payload, null, 2)"
            :label="t('action.copy')"
          />
        </div>
        <pre class="json-block mt-3">{{ JSON.stringify(selectedJob.payload, null, 2) }}</pre>

        <div class="d-flex align-center justify-space-between mt-8">
          <h3 class="detail-heading">{{ t("Result") }}</h3>
          <AdminCopyButton
            :value="JSON.stringify(selectedJob.result, null, 2)"
            :label="t('action.copy')"
          />
        </div>
        <pre class="json-block mt-3">{{ JSON.stringify(selectedJob.result, null, 2) }}</pre>
      </div>
    </AdminResponsiveDrawer>
  </div>
</template>

<style scoped>
/* Details read as a label in the caption size over its value, with a
   hairline between rows. */
.detail-list {
  padding: 0;
  background: transparent;
}

.detail-list :deep(.v-list-item) {
  min-height: 0;
  padding: var(--mbc-space-sm) 0;
  border-radius: 0;
}

.detail-list :deep(.v-list-item + .v-list-item) {
  border-top: 1px solid var(--mbc-line);
}

.detail-list :deep(.v-list-item-title) {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
  font-weight: 500;
}

.detail-list :deep(.v-list-item-subtitle) {
  margin-top: 2px;
  color: var(--mbc-text);
  font-size: var(--mbc-size-table);
  line-height: var(--mbc-leading-table);
  opacity: 1;
  overflow-wrap: anywhere;
  white-space: normal;
  -webkit-line-clamp: unset;
}

.detail-heading {
  margin: 0;
  font-size: var(--mbc-size-section);
  line-height: var(--mbc-leading-section);
  font-weight: var(--mbc-weight-section);
}

/* Raw JSON on an inset group, in the caption size. */
.json-block {
  max-height: 320px;
  overflow: auto;
  padding: var(--mbc-space-md);
  border-radius: var(--mbc-radius-md);
  background: var(--mbc-surface-subtle);
  color: var(--mbc-text);
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
