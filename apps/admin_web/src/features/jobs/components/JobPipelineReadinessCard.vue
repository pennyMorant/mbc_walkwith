<script setup lang="ts">
import type { SermonProductionPipelineStatusResponse } from "@mbc/api-contracts";

import { formatAdminDateTime } from "@/core/i18n/date_time";
import { useI18n } from "@/core/i18n/i18n";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";
import AdminRetryAlert from "@/core/ui/AdminRetryAlert.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";

import { jobCheckLabel, jobCheckTone } from "../job_presenters";

defineProps<{
  status: SermonProductionPipelineStatusResponse | undefined;
  pending: boolean;
  fetching: boolean;
  errorMessage: string;
}>();
defineEmits<{ retry: [] }>();

const { locale, t } = useI18n();

const checkIcons = {
  ready: "mdi-check-circle-outline",
  warning: "mdi-alert-circle-outline",
  blocked: "mdi-close-circle-outline"
} as const;
</script>

<template>
  <v-card class="job-readiness mt-6">
    <AdminPanelHeader
      class="px-4 pt-4"
      :title="t('jobs.readinessTitle')"
      :subtitle="t('jobs.pipelineChecks')"
    >
      <template v-if="status" #actions>
        <AdminStatusBadge
          :label="status.ready ? t('Ready') : t('Needs setup')"
          :tone="status.ready ? 'success' : 'warning'"
        />
      </template>
    </AdminPanelHeader>

    <AdminDataState
      :pending="pending && !status"
      :error-message="status ? '' : errorMessage"
      :empty="false"
      empty-title=""
      :retry-label="t('common.refresh')"
      @retry="$emit('retry')"
    >
      <v-progress-linear
        v-if="fetching && status"
        indeterminate
        color="primary"
        class="mt-4"
      />
      <AdminRetryAlert
        :message="status ? errorMessage : ''"
        :retry-label="t('common.refresh')"
        class="mx-4 mt-4"
        @retry="$emit('retry')"
      />
      <template v-if="status">
        <ul class="job-readiness__checks">
          <li v-for="check in status.checks" :key="check.id" class="job-readiness__check">
            <v-icon
              class="job-readiness__icon"
              :class="`job-readiness__icon--${check.status}`"
              :icon="checkIcons[check.status]"
              size="18"
            />
            <span class="job-readiness__text">
              <span class="job-readiness__label">{{ t(check.label) }}</span>
              <span class="job-readiness__detail">{{ check.detail }}</span>
            </span>
            <AdminStatusBadge
              :label="jobCheckLabel(t, check.status)"
              :tone="jobCheckTone(check.status)"
            />
          </li>
        </ul>
        <div class="job-readiness__checked">
          {{ t("jobs.checkedAt").replace("{time}", formatAdminDateTime(status.updatedAt, locale)) }}
        </div>
      </template>
    </AdminDataState>
  </v-card>
</template>

<style scoped>
/* One hairline row per check: its status icon, the check and its detail,
   the badge at the row end. */
.job-readiness__checks {
  margin: var(--mbc-space-lg) 0 0;
  padding: 0;
  list-style: none;
  border-top: 1px solid var(--mbc-line);
}

.job-readiness__check {
  display: grid;
  min-height: 48px;
  grid-template-columns: 18px minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--mbc-space-md);
  padding: var(--mbc-space-sm) var(--mbc-space-lg);
}

.job-readiness__check + .job-readiness__check {
  border-top: 1px solid var(--mbc-line);
}

.job-readiness__icon--ready {
  color: var(--mbc-success);
}

.job-readiness__icon--warning {
  color: var(--mbc-warning);
}

.job-readiness__icon--blocked {
  color: var(--mbc-danger);
}

.job-readiness__text {
  display: flex;
  min-width: 0;
  flex-direction: column;
}

.job-readiness__label {
  font-size: var(--mbc-size-table);
  line-height: var(--mbc-leading-table);
  font-weight: 500;
}

.job-readiness__detail,
.job-readiness__checked {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
  overflow-wrap: anywhere;
}

.job-readiness__checked {
  padding: var(--mbc-space-md) var(--mbc-space-lg);
  border-top: 1px solid var(--mbc-line);
}
</style>
