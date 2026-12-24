<script setup lang="ts">
import AdminCopyButton from "@/core/ui/AdminCopyButton.vue";
import AdminDrawerHeader from "@/core/ui/AdminDrawerHeader.vue";
import AdminPageHeader from "@/core/ui/AdminPageHeader.vue";
import AdminRefreshButton from "@/core/ui/AdminRefreshButton.vue";
import AdminResponsiveDrawer from "@/core/ui/AdminResponsiveDrawer.vue";

import JobFailureDiagnostics from "../components/JobFailureDiagnostics.vue";
import JobPipelineReadinessCard from "../components/JobPipelineReadinessCard.vue";
import JobQueueCard from "../components/JobQueueCard.vue";
import JobStatsWorkspace from "../components/JobStatsWorkspace.vue";
import { useJobsPageController } from "../composables/use_jobs_page_controller";
import { jobResourceLabel, jobStatusLabel, jobTypeLabel } from "../job_presenters";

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
  sermonOptions,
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
  pipelineStatusColor,
  refreshAll,
  refreshJobs,
  refreshPipelineStatus,
  refreshStats,
  statusColor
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
      :status-color="pipelineStatusColor"
      @retry="refreshPipelineStatus"
    />

    <JobStatsWorkspace
      :stats="statsQuery.data.value"
      :pending="statsQuery.isPending.value"
      :fetching="statsQuery.isFetching.value"
      :error-message="statsErrorMessage"
      :status-color="statusColor"
      :job-age-label="jobAgeLabel"
      @retry="refreshStats"
      @open-job="openJob"
    />

    <v-row class="mt-6" dense>
      <v-col cols="12">
        <JobQueueCard
          :filters="filters"
          :job-statuses="jobStatuses"
          :job-types="jobTypes"
          :sermon-options="sermonOptions"
          :jobs="jobs"
          :next-cursor="nextCursor"
          :is-pending="jobsQuery.isPending.value"
          :is-fetching="jobsQuery.isFetching.value"
          :error-message="jobsErrorMessage"
          :status-color="statusColor"
          :filter-state="jobFilterState"
          @retry="refreshJobs"
          @load-more="loadMore"
          @open-job="openJob"
        />
      </v-col>
    </v-row>

    <AdminResponsiveDrawer v-model="drawer" :desktop-width="520">
      <div v-if="selectedJob" class="pa-5">
        <AdminDrawerHeader
          :title="jobTypeLabel(t, selectedJob.type)"
          :subtitle="selectedJob.id"
          :close-label="t('common.close')"
          @close="drawer = false"
        >
          <template #meta>
            <div class="d-flex align-center ga-1">
              <v-chip :color="statusColor(selectedJob.status)">
                {{ jobStatusLabel(t, selectedJob.status) }}
              </v-chip>
              <AdminCopyButton :value="selectedJob.id" :label="t('action.copy')" />
            </div>
          </template>
        </AdminDrawerHeader>

        <v-divider class="my-5" />
        <div class="text-subtitle-2 font-weight-bold">{{ t("Resource") }}</div>
        <div class="d-flex align-center ga-1 text-body-2 mt-1">
          <span>{{ jobResourceLabel(t, selectedJob) }}</span>
          <AdminCopyButton
            v-if="selectedJob.resourceId"
            :value="selectedJob.resourceId"
            :label="t('action.copy')"
          />
        </div>

        <div class="text-subtitle-2 font-weight-bold mt-5">{{ t("Timing") }}</div>
        <v-list density="compact">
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

        <div class="d-flex align-center justify-space-between mt-5">
          <div class="text-subtitle-2 font-weight-bold">{{ t("Payload") }}</div>
          <AdminCopyButton
            :value="JSON.stringify(selectedJob.payload, null, 2)"
            :label="t('action.copy')"
          />
        </div>
        <pre class="json-block">{{ JSON.stringify(selectedJob.payload, null, 2) }}</pre>

        <div class="d-flex align-center justify-space-between mt-5">
          <div class="text-subtitle-2 font-weight-bold">{{ t("Result") }}</div>
          <AdminCopyButton
            :value="JSON.stringify(selectedJob.result, null, 2)"
            :label="t('action.copy')"
          />
        </div>
        <pre class="json-block">{{ JSON.stringify(selectedJob.result, null, 2) }}</pre>

        <JobFailureDiagnostics :job="selectedJob" />

        <v-alert
          v-if="selectedJobActionErrorMessage"
          type="error"
          variant="tonal"
          class="mt-5"
        >
          {{ selectedJobActionErrorMessage }}
        </v-alert>

        <div v-if="canManage" class="d-flex ga-2 mt-6">
          <v-btn
            color="success"
            variant="tonal"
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
            variant="tonal"
            :disabled="!canCancelSelected || isJobCommandPending"
            :loading="isCancelPending"
            @click="cancelSelectedJob"
          >
            {{ t("Cancel") }}
          </v-btn>
        </div>
      </div>
    </AdminResponsiveDrawer>
  </div>
</template>

<style scoped>
.json-block {
  margin: 8px 0 0;
  padding: 12px;
  border-radius: 8px;
  background: rgba(20, 24, 22, 0.06);
  overflow: auto;
  font-size: 12px;
}
</style>
