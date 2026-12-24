<script setup lang="ts">
import type { Job, JobStatus, JobType } from "@mbc/api-contracts";

import { formatAdminDateTime } from "@/core/i18n/date_time";
import { useI18n } from "@/core/i18n/i18n";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminMobileRecord from "@/core/ui/AdminMobileRecord.vue";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";
import AdminRetryAlert from "@/core/ui/AdminRetryAlert.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import AdminShownCount from "@/core/ui/AdminShownCount.vue";
import AdminTableActionRow from "@/core/ui/AdminTableActionRow.vue";
import type { AdminNameOption } from "@/core/query/use_admin_name_options";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";

import type { JobQueueFilterForm } from "../composables/use_job_queue_query";
import {
  jobResourceLabel,
  jobStatusItems,
  jobStatusLabel,
  jobTypeItems,
  jobTypeLabel
} from "../job_presenters";

defineProps<{
  filters: JobQueueFilterForm;
  /** Sermon titles for the record filter; null when sermons cannot be read. */
  sermonOptions: AdminNameOption[] | null;
  jobStatuses: Array<JobStatus | "">;
  jobTypes: JobType[];
  jobs: Job[];
  nextCursor: string | null;
  isPending: boolean;
  isFetching: boolean;
  errorMessage: string;
  statusColor: (status: JobStatus) => string;
  filterState: AdminFilterBarState;
}>();
defineEmits<{
  loadMore: [];
  openJob: [job: Job];
  retry: [];
}>();

const { locale, t } = useI18n();
</script>

<template>
  <v-card>
    <div class="pa-5">
      <AdminPanelHeader
        :title="t('Job queue')"
        :subtitle="t('jobs.filterSubtitle')"
      >
        <template #actions>
          <AdminShownCount :count="jobs.length" :more="Boolean(nextCursor)" />
        </template>
      </AdminPanelHeader>
      <AdminFilterBar class="mt-4" :state="filterState">
        <v-select
          v-model="filters.status"
          class="admin-filter-control"
          :label="t('Status')"
          :items="jobStatusItems(t, jobStatuses)"
          density="compact"
          variant="outlined"
          hide-details
        />
        <v-select
          v-model="filters.type"
          class="admin-filter-control"
          :label="t('Type')"
          :items="jobTypeItems(t, jobTypes)"
          density="compact"
          variant="outlined"
          hide-details
        />
        <v-autocomplete
          v-if="sermonOptions"
          v-model="filters.sermonId"
          class="admin-filter-control"
          :label="t('jobs.sermonFilter')"
          :items="[{ title: t('jobs.allSermons'), value: '' }, ...sermonOptions]"
          :no-data-text="t('filters.noMatches')"
          density="compact"
          variant="outlined"
          hide-details
        />
      </AdminFilterBar>
    </div>
    <v-divider />

    <AdminDataState
      :pending="isPending && jobs.length === 0"
      :error-message="jobs.length === 0 ? errorMessage : ''"
      :empty="!isPending && !errorMessage && jobs.length === 0"
      :empty-title="t('jobs.noJobs')"
      :retry-label="t('common.refresh')"
      @retry="$emit('retry')"
    >
      <v-progress-linear
        v-if="isFetching && jobs.length > 0"
        indeterminate
        color="primary"
      />
      <AdminRetryAlert
        :message="jobs.length > 0 ? errorMessage : ''"
        :retry-label="t('common.refresh')"
        class="ma-4"
        @retry="$emit('retry')"
      />
      <AdminResponsiveTable>
        <template #desktop>
      <v-table hover>
        <thead>
          <tr>
            <th>{{ t("Type") }}</th>
            <th>{{ t("Status") }}</th>
            <th>{{ t("Resource") }}</th>
            <th>{{ t("Attempts") }}</th>
            <th>{{ t("Created") }}</th>
          </tr>
        </thead>
        <tbody>
          <AdminTableActionRow
            v-for="job in jobs"
            :key="job.id"
            @activate="$emit('openJob', job)"
          >
            <td class="font-weight-bold">{{ jobTypeLabel(t, job.type) }}</td>
            <td>
              <v-chip size="small" :color="statusColor(job.status)">
                {{ jobStatusLabel(t, job.status) }}
              </v-chip>
            </td>
            <td>{{ jobResourceLabel(t, job) }}</td>
            <td>{{ job.attempts }} / {{ job.maxAttempts }}</td>
            <td>{{ formatAdminDateTime(job.createdAt, locale) }}</td>
          </AdminTableActionRow>
        </tbody>
      </v-table>

        </template>
        <template #mobile>
      <div>
        <AdminMobileRecord
          v-for="job in jobs"
          :key="job.id"
          @activate="$emit('openJob', job)"
        >
          <strong>{{ jobTypeLabel(t, job.type) }}</strong>
          <span>{{ jobResourceLabel(t, job) }}</span>
          <span>{{ formatAdminDateTime(job.createdAt, locale) }}</span>
          <template #trailing>
            <v-chip size="small" :color="statusColor(job.status)">
              {{ jobStatusLabel(t, job.status) }}
            </v-chip>
            <span>{{ t("Attempts") }}: {{ job.attempts }} / {{ job.maxAttempts }}</span>
          </template>
        </AdminMobileRecord>
      </div>
        </template>
      </AdminResponsiveTable>

      <div v-if="nextCursor" class="pa-4 d-flex justify-center">
        <v-btn
          variant="tonal"
          :loading="isFetching"
          @click="$emit('loadMore')"
        >
          {{ t("Load more") }}
        </v-btn>
      </div>
    </AdminDataState>
  </v-card>
</template>
