<script setup lang="ts">
import { useI18n } from "@/core/i18n/i18n";
import AdminRefreshButton from "@/core/ui/AdminRefreshButton.vue";
import AdminSection from "@/core/ui/AdminSection.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import type {
  SermonPipelineAction,
  SermonPipelineStep
} from "../sermon_pipeline";
import { sermonPipelineStepTone } from "../sermon_presenters";

defineProps<{
  steps: SermonPipelineStep[];
  progress: number;
  nextStep: SermonPipelineStep | null;
  workflowRefreshing: boolean;
}>();

const emit = defineEmits<{
  refresh: [];
  action: [action: SermonPipelineAction];
}>();

const { t } = useI18n();
</script>

<template>
  <div>
    <AdminSection
      class="mb-4"
      :level="3"
      :title="t('Sermon pipeline')"
      :description="
        nextStep
          ? `${t('sermons.pipelineNext')}: ${nextStep.title}`
          : t('sermons.pipelineComplete')
      "
    >
      <template #actions>
        <v-chip class="admin-tabular" size="small" variant="tonal">
          {{ progress }}%
        </v-chip>
        <AdminRefreshButton
          :label="t('common.refresh')"
          :loading="workflowRefreshing"
          @refresh="emit('refresh')"
        />
      </template>

      <v-progress-linear
        color="primary"
        height="8"
        rounded
        :model-value="progress"
        :aria-label="t('Sermon pipeline')"
      />

      <v-alert type="info" variant="tonal" class="mt-4">
        {{
          t(
            "Sermon transcript, outline, and Scripture references are prepared locally and edited here before review."
          )
        }}
      </v-alert>
    </AdminSection>

    <v-card
      v-for="step in steps"
      :key="step.id"
      variant="outlined"
      class="pa-4 mb-3 pipeline-step"
    >
      <div class="d-flex align-start justify-space-between ga-4">
        <div class="d-flex align-start ga-3">
          <v-icon class="pipeline-step__icon mt-1" size="18" :icon="step.icon" />
          <div>
            <div class="d-flex align-center ga-2 flex-wrap">
              <div class="text-body-2 font-weight-medium">
                {{ step.title }}
              </div>
              <AdminStatusBadge
                :label="step.stateLabel"
                :tone="sermonPipelineStepTone(step.state)"
              />
            </div>
            <div class="text-body-2 text-medium-emphasis mt-1">
              {{ step.subtitle }}
            </div>
            <div class="text-caption text-medium-emphasis mt-1">
              {{ step.detail }}
            </div>
          </div>
        </div>

        <div v-if="step.action" class="pipeline-step__action">
          <v-btn
            size="small"
            variant="outlined"
            :loading="step.action.loading"
            :disabled="step.action.disabled"
            @click="emit('action', step.action)"
          >
            {{ step.action.label }}
          </v-btn>
          <div
            v-if="step.action.disabled && step.action.disabledReason"
            class="text-caption text-medium-emphasis mt-1"
          >
            {{ step.action.disabledReason }}
          </div>
        </div>
      </div>
    </v-card>
  </div>
</template>

<style scoped>
.pipeline-step__icon {
  color: var(--mbc-text-2);
}

.pipeline-step__action {
  min-width: 150px;
  text-align: right;
}

@media (max-width: 640px) {
  .pipeline-step__action {
    min-width: 0;
    text-align: left;
  }
}
</style>
