<script setup lang="ts">
import type { Job, JobStatsResponse, JobStatus } from "@mbc/api-contracts";
import { computed } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";
import AdminRetryAlert from "@/core/ui/AdminRetryAlert.vue";
import AdminStatGroup, { type AdminStatItem } from "@/core/ui/AdminStatGroup.vue";

import { jobResourceLabel, jobStatusLabel, jobTypeLabel } from "../job_presenters";

const props = defineProps<{
  stats: JobStatsResponse | undefined;
  pending: boolean;
  fetching: boolean;
  errorMessage: string;
  jobAgeLabel: (job: Job) => string;
}>();
defineEmits<{ openJob: [job: Job]; retry: [] }>();

const { t } = useI18n();

function statusCount(status: JobStatus) {
  return props.stats?.byStatus[status] ?? 0;
}

// The queue by status, in one row of figures; failures are marked when any.
const statusFigures = computed<AdminStatItem[]>(() =>
  (["queued", "running", "failed", "succeeded"] as JobStatus[]).map((status) => ({
    id: status,
    label: jobStatusLabel(t, status),
    value: statusCount(status),
    tone: status === "failed" && statusCount(status) > 0 ? "error" : undefined
  }))
);

// The three recent lists share one shape: a title, the jobs and what each
// row says under its name.
const recentLists = computed(() => {
  const stats = props.stats;
  if (!stats) return [];
  const resourceAndAge = (job: Job) => `${jobResourceLabel(t, job)} · ${props.jobAgeLabel(job)}`;
  return [
    {
      id: "running",
      title: t("Running now"),
      empty: t("No running jobs."),
      jobs: stats.recentRunning,
      detail: resourceAndAge
    },
    {
      id: "failures",
      title: t("Recent failures"),
      empty: t("No recent failures."),
      jobs: stats.recentFailures,
      detail: (job: Job) => job.errorMessage || props.jobAgeLabel(job)
    },
    {
      id: "completed",
      title: t("Recent completed"),
      empty: t("No completed jobs yet."),
      jobs: stats.recentSucceeded,
      detail: resourceAndAge
    }
  ];
});
</script>

<template>
  <div
    :class="[
      'job-stats-workspace',
      { 'job-stats-workspace--state': !stats }
    ]"
  >
    <AdminDataState
      :pending="pending && !stats"
      :error-message="stats ? '' : errorMessage"
      :empty="false"
      empty-title=""
      :retry-label="t('common.refresh')"
      @retry="$emit('retry')"
    >
      <v-progress-linear
        v-if="fetching && stats"
        indeterminate
        color="primary"
        class="mb-4"
      />
      <AdminRetryAlert
        :message="stats ? errorMessage : ''"
        :retry-label="t('common.refresh')"
        class="mb-4"
        @retry="$emit('retry')"
      />

      <template v-if="stats">
        <AdminStatGroup :items="statusFigures" />

        <div class="job-stats__grid">
          <v-card class="job-stats__card">
            <AdminPanelHeader :title="t('Local package workflow')" />
            <p class="job-stats__text">
              {{
                t(
                  "Sermon text, outline, and Scripture references are prepared locally. The server only stores reviewed packages and historical diagnostics."
                )
              }}
            </p>
          </v-card>

          <v-card class="job-stats__card">
            <AdminPanelHeader :title="t('Failure health')" />
            <dl class="job-stats__figures">
              <div class="job-stats__figure">
                <dt>{{ t("Retryable") }}</dt>
                <dd class="admin-tabular">{{ stats.retryableFailed }}</dd>
              </div>
              <div class="job-stats__figure">
                <dt>{{ t("Exhausted") }}</dt>
                <dd class="admin-tabular">{{ stats.exhaustedFailed }}</dd>
              </div>
            </dl>
          </v-card>
        </div>

        <div class="job-stats__grid job-stats__grid--lists">
          <v-card v-for="list in recentLists" :key="list.id">
            <AdminPanelHeader class="px-4 pt-4" :title="list.title" />
            <p v-if="list.jobs.length === 0" class="job-stats__empty">
              {{ list.empty }}
            </p>
            <ul v-else class="job-stats__rows">
              <li v-for="job in list.jobs" :key="job.id">
                <button type="button" class="job-stats__row" @click="$emit('openJob', job)">
                  <span class="job-stats__main">
                    <span class="job-stats__name">{{ jobTypeLabel(t, job.type) }}</span>
                    <span class="job-stats__detail">{{ list.detail(job) }}</span>
                  </span>
                  <span class="job-stats__attempts admin-tabular" :title="t('Attempts')">
                    {{ job.attempts }} / {{ job.maxAttempts }}
                  </span>
                </button>
              </li>
            </ul>
          </v-card>
        </div>
      </template>
    </AdminDataState>
  </div>
</template>

<style scoped>
.job-stats-workspace {
  margin-top: var(--mbc-space-2xl);
}

.job-stats-workspace--state {
  overflow: hidden;
  border: 1px solid var(--mbc-line);
  border-radius: var(--mbc-radius-lg);
  background: var(--mbc-surface);
}

.job-stats__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--mbc-space-lg);
  margin-top: var(--mbc-space-lg);
}

.job-stats__grid--lists {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.job-stats__card {
  padding: var(--mbc-space-lg);
}

.job-stats__text,
.job-stats__empty {
  margin: var(--mbc-space-sm) 0 0;
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
}

.job-stats__empty {
  margin: 0;
  padding: var(--mbc-space-sm) var(--mbc-space-lg) var(--mbc-space-lg);
}

/* Failure figures as two quiet rows, the value at the row end. */
.job-stats__figures {
  margin: var(--mbc-space-sm) 0 0;
}

.job-stats__figure {
  display: flex;
  min-height: 40px;
  align-items: center;
  justify-content: space-between;
  gap: var(--mbc-space-md);
  font-size: var(--mbc-size-table);
  line-height: var(--mbc-leading-table);
}

.job-stats__figure + .job-stats__figure {
  border-top: 1px solid var(--mbc-line);
}

.job-stats__figure dt {
  color: var(--mbc-text-2);
}

.job-stats__figure dd {
  margin: 0;
  font-weight: 500;
}

/* Recent jobs: hairline rows that open the job. */
.job-stats__rows {
  margin: var(--mbc-space-md) 0 0;
  padding: 0;
  list-style: none;
  border-top: 1px solid var(--mbc-line);
}

.job-stats__rows li + li {
  border-top: 1px solid var(--mbc-line);
}

.job-stats__row {
  display: flex;
  width: 100%;
  min-height: 48px;
  align-items: center;
  gap: var(--mbc-space-md);
  padding: var(--mbc-space-sm) var(--mbc-space-lg);
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background-color var(--mbc-duration-fast) var(--mbc-ease-standard);
}

@media (hover: hover) {
  .job-stats__row:hover {
    background: var(--mbc-surface-hover);
  }
}

.job-stats__row:focus-visible {
  outline: 2px solid var(--mbc-accent);
  outline-offset: -2px;
}

.job-stats__main {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
}

.job-stats__name {
  font-size: var(--mbc-size-table);
  line-height: var(--mbc-leading-table);
  font-weight: 500;
}

.job-stats__detail,
.job-stats__attempts {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
}

.job-stats__detail {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.job-stats__attempts {
  flex: none;
  white-space: nowrap;
}

@media (max-width: 959px) {
  .job-stats__grid,
  .job-stats__grid--lists {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
