<script setup lang="ts">
import {
  jobResultErrorSchema,
  jobResultLifecycleSchema,
  type Job
} from "@mbc/api-contracts";
import { computed } from "vue";

import { useI18n } from "@/core/i18n/i18n";

import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";

import { jobLifecycleLabel, jobLifecycleTone } from "../job_presenters";

const props = withDefaults(defineProps<{
  job: Job;
  compact?: boolean;
}>(), {
  compact: false
});

const { t } = useI18n();

const resultRecord = computed(() => recordFromUnknown(props.job.result));

const lifecycle = computed(() => {
  const parsed = jobResultLifecycleSchema.safeParse(
    resultRecord.value?.lifecycle
  );
  return parsed.success ? parsed.data : null;
});

const error = computed(() => {
  const parsed = jobResultErrorSchema.safeParse(resultRecord.value?.error);
  return parsed.success ? parsed.data : null;
});

const phase = computed(() => stringFromUnknown(resultRecord.value?.phase));
const suggestedAction = computed(() =>
  stringFromUnknown(resultRecord.value?.suggestedAction)
);

const shouldShow = computed(
  () =>
    props.job.status === "failed" ||
    Boolean(props.job.errorMessage || lifecycle.value || error.value)
);

const retryableLabel = computed(() =>
  labelFromBoolean(error.value?.retryable ?? lifecycle.value?.retryable)
);

const recoverableLabel = computed(() =>
  labelFromBoolean(error.value?.recoverable)
);

function labelFromBoolean(value: boolean | undefined) {
  if (value === undefined) {
    return t("common.notSet");
  }
  return value ? t("common.yes") : t("common.no");
}

function recordFromUnknown(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

function stringFromUnknown(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

function formatJson(value: unknown) {
  return JSON.stringify(value, null, 2);
}
</script>

<template>
  <!-- A failed job's diagnosis: what went wrong, the facts on an inset
       group, what to do next, then the raw evidence folded away. -->
  <section v-if="shouldShow" :class="['job-failure', props.compact ? 'mt-4' : 'mt-8']">
    <div class="job-failure__head">
      <h3 class="job-failure__title">{{ t("jobs.failureDiagnostics") }}</h3>
      <AdminStatusBadge
        v-if="lifecycle"
        :label="jobLifecycleLabel(t, lifecycle.state)"
        :tone="jobLifecycleTone(lifecycle.state)"
      />
    </div>
    <p v-if="props.job.errorMessage" class="job-failure__message">
      {{ props.job.errorMessage }}
    </p>

    <dl class="job-failure__facts">
      <div v-if="error">
        <dt>{{ t("Code") }}</dt>
        <dd>{{ error.code }}</dd>
      </div>
      <div v-if="error">
        <dt>{{ t("Category") }}</dt>
        <dd>{{ error.category }}</dd>
      </div>
      <div v-if="phase">
        <dt>{{ t("Phase") }}</dt>
        <dd>{{ phase }}</dd>
      </div>
      <div v-if="error?.sourceLayer">
        <dt>{{ t("Owner layer") }}</dt>
        <dd>{{ error.sourceLayer }}</dd>
      </div>
      <div>
        <dt>{{ t("Retryable") }}</dt>
        <dd>{{ retryableLabel }}</dd>
      </div>
      <div>
        <dt>{{ t("Recoverable") }}</dt>
        <dd>{{ recoverableLabel }}</dd>
      </div>
      <div v-if="error?.nextAction || lifecycle?.nextAction" class="job-failure__wide">
        <dt>{{ t("Next action") }}</dt>
        <dd>{{ error?.nextAction || lifecycle?.nextAction }}</dd>
      </div>
      <div v-if="suggestedAction" class="job-failure__wide">
        <dt>{{ t("Suggested action") }}</dt>
        <dd>{{ suggestedAction }}</dd>
      </div>
    </dl>

    <v-expansion-panels
      v-if="error && !props.compact"
      class="job-failure__evidence"
      variant="accordion"
    >
      <v-expansion-panel>
        <v-expansion-panel-title>
          {{ t("jobs.diagnosticsEvidence") }}
        </v-expansion-panel-title>
        <v-expansion-panel-text>
          <pre class="job-failure__json">{{ formatJson(error.evidence) }}</pre>
        </v-expansion-panel-text>
      </v-expansion-panel>
      <v-expansion-panel>
        <v-expansion-panel-title>
          {{ t("jobs.diagnosticsDetails") }}
        </v-expansion-panel-title>
        <v-expansion-panel-text>
          <pre class="job-failure__json">{{ formatJson(error.details) }}</pre>
        </v-expansion-panel-text>
      </v-expansion-panel>
    </v-expansion-panels>
  </section>
</template>

<style scoped>
.job-failure__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--mbc-space-md);
}

.job-failure__title {
  margin: 0;
  font-size: var(--mbc-size-section);
  line-height: var(--mbc-leading-section);
  font-weight: var(--mbc-weight-section);
}

.job-failure__message {
  margin: var(--mbc-space-xs) 0 0;
  color: var(--mbc-danger);
  font-size: var(--mbc-size-table);
  line-height: var(--mbc-leading-table);
  overflow-wrap: anywhere;
}

/* The facts two to a row on an inset group. */
.job-failure__facts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--mbc-space-md) var(--mbc-space-lg);
  margin: var(--mbc-space-md) 0 0;
  padding: var(--mbc-space-lg);
  border-radius: var(--mbc-radius-md);
  background: var(--mbc-surface-subtle);
}

.job-failure__wide {
  grid-column: 1 / -1;
}

.job-failure__facts dt {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
}

.job-failure__facts dd {
  margin: 2px 0 0;
  font-size: var(--mbc-size-table);
  line-height: var(--mbc-leading-table);
  font-weight: 500;
  overflow-wrap: anywhere;
}

.job-failure__evidence {
  margin-top: var(--mbc-space-md);
}

.job-failure__json {
  margin: 0;
  overflow: auto;
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

@media (max-width: 599px) {
  .job-failure__facts {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
