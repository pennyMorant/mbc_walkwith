<script setup lang="ts">
import type { Job, JobStatus, JobType } from "@mbc/api-contracts";

import { formatAdminDateTime, formatAdminShortDateTime } from "@/core/i18n/date_time";
import { useI18n } from "@/core/i18n/i18n";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
import AdminMobileRecord from "@/core/ui/AdminMobileRecord.vue";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";
import AdminRetryAlert from "@/core/ui/AdminRetryAlert.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import AdminShownCount from "@/core/ui/AdminShownCount.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import AdminTableActionRow from "@/core/ui/AdminTableActionRow.vue";
import type { AdminNameOption } from "@/core/query/use_admin_name_options";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";

import type { JobQueueFilterForm } from "../composables/use_job_queue_query";
import {
  jobResourceLabel,
  jobStatusItems,
  jobStatusLabel,
  jobStatusTone,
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
    <AdminPanelHeader
      class="px-4 pt-4"
      :title="t('Job queue')"
      :subtitle="t('jobs.filterSubtitle')"
    />
    <AdminFilterBar class="pa-4" :state="filterState">
      <AdminFilterSelect
        v-model="filters.status"
        :label="t('Status')"
        :items="jobStatusItems(t, jobStatuses)"
      />
      <AdminFilterSelect
        v-model="filters.type"
        :label="t('Type')"
        :items="jobTypeItems(t, jobTypes)"
      />
      <AdminFilterSelect
        v-if="sermonOptions"
        v-model="filters.sermonId"
        picker
        :label="t('jobs.sermonFilter')"
        :items="[{ title: t('jobs.allSermons'), value: '' }, ...sermonOptions]"
        :no-data-text="t('filters.noMatches')"
      />
      <template #meta>
        <AdminShownCount :count="jobs.length" :more="Boolean(nextCursor)" />
      </template>
    </AdminFilterBar>
    <v-divider />

    <AdminDataState
      :pending="isPending && jobs.length === 0"
      :error-message="jobs.length === 0 ? errorMessage : ''"
      :empty="!isPending && !errorMessage && jobs.length === 0"
      :empty-title="t('jobs.noJobs')"
      empty-icon="mdi-tray-full"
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
                <th class="text-right">{{ t("Attempts") }}</th>
                <th>{{ t("Created") }}</th>
              </tr>
            </thead>
            <tbody>
              <AdminTableActionRow
                v-for="job in jobs"
                :key="job.id"
                @activate="$emit('openJob', job)"
              >
                <td class="font-weight-medium">{{ jobTypeLabel(t, job.type) }}</td>
                <td>
                  <AdminStatusBadge
                    :label="jobStatusLabel(t, job.status)"
                    :tone="jobStatusTone(job.status)"
                  />
                </td>
                <td>{{ jobResourceLabel(t, job) }}</td>
                <td class="admin-num text-no-wrap">{{ job.attempts }} / {{ job.maxAttempts }}</td>
                <td class="text-no-wrap" :title="formatAdminDateTime(job.createdAt, locale)">
                  {{ formatAdminShortDateTime(job.createdAt, locale) }}
                </td>
              </AdminTableActionRow>
            </tbody>
          </v-table>
        </template>
        <template #mobile>
          <AdminMobileRecord
            v-for="job in jobs"
            :key="job.id"
            @activate="$emit('openJob', job)"
          >
            <strong>{{ jobTypeLabel(t, job.type) }}</strong>
            <span>{{ jobResourceLabel(t, job) }}</span>
            <span>{{ formatAdminShortDateTime(job.createdAt, locale) }}</span>
            <template #trailing>
              <AdminStatusBadge
                :label="jobStatusLabel(t, job.status)"
                :tone="jobStatusTone(job.status)"
              />
              <span>{{ t("Attempts") }}: {{ job.attempts }} / {{ job.maxAttempts }}</span>
            </template>
          </AdminMobileRecord>
        </template>
      </AdminResponsiveTable>

      <template v-if="nextCursor">
        <v-divider />
        <div class="pa-4 d-flex justify-center">
          <v-btn
            variant="outlined"
            :loading="isFetching"
            @click="$emit('loadMore')"
          >
            {{ t("Load more") }}
          </v-btn>
        </div>
      </template>
    </AdminDataState>
  </v-card>
</template>
