<script setup lang="ts">
import type {
  DiscipleshipJourneyCreateRequest,
  DiscipleshipStage,
  DiscipleshipTask,
  DiscipleshipTaskReferenceType
} from "@mbc/api-contracts";
import { computed } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import AdminSection from "@/core/ui/AdminSection.vue";
import DiscipleshipJourneyFields from "./DiscipleshipJourneyFields.vue";
import DiscipleshipRecoveryAlerts from "./DiscipleshipRecoveryAlerts.vue";
import DiscipleshipStagesTable from "./DiscipleshipStagesTable.vue";
import DiscipleshipTasksTable from "./DiscipleshipTasksTable.vue";

type StageForm = {
  title: string;
  description: string;
  position: number;
};

type TaskForm = {
  stageId: string;
  title: string;
  description: string;
  referenceType: DiscipleshipTaskReferenceType;
  referenceId: string;
  required: boolean;
  position: number;
};

const props = defineProps<{
  canAddStage: boolean;
  canAddTask: boolean;
  canManage: boolean;
  canSaveJourney: boolean;
  journeyCommandError: string;
  journeyForm: DiscipleshipJourneyCreateRequest;
  journeyStatusItems: unknown[];
  lastCreatedStageId: string;
  savingJourney: boolean;
  savingStage: boolean;
  savingTask: boolean;
  stageForm: StageForm;
  stages: DiscipleshipStage[];
  structureCommandError: string;
  structureErrorMessage: string;
  structurePending: boolean;
  structureRefreshErrorMessage: string;
  taskForm: TaskForm;
  taskReferenceTypeItems: unknown[];
  tasks: DiscipleshipTask[];
}>();

defineEmits<{
  addStage: [];
  addTask: [];
  retryStructure: [];
  saveJourney: [];
}>();

const { t } = useI18n();

const stageOptions = computed(() => [
  { title: t("No stage"), value: "" },
  ...props.stages.map((stage) => ({
    title: `${stage.position + 1}. ${stage.title}`,
    value: stage.id
  }))
]);
</script>

<template>
  <div>
    <AdminSection :title="t('Journey')" :level="3">
      <DiscipleshipRecoveryAlerts :error-message="journeyCommandError" />
      <DiscipleshipJourneyFields
        :can-manage="canManage"
        :can-save="canSaveJourney"
        :form="journeyForm"
        :saving="savingJourney"
        :status-items="journeyStatusItems"
        @save="$emit('saveJourney')"
      />
    </AdminSection>

    <AdminSection
      :title="t('Journey stage')"
      :description="t('discipleship.stagesHint')"
      :level="3"
    >
      <DiscipleshipRecoveryAlerts
        :error-message="structureErrorMessage || structureCommandError"
        :refresh-error-message="structureRefreshErrorMessage"
        @retry="$emit('retryStructure')"
      />
      <v-btn
        v-if="structureErrorMessage"
        class="mb-4"
        size="small"
        variant="outlined"
        @click="$emit('retryStructure')"
      >
        {{ t("common.refresh") }}
      </v-btn>
      <v-alert
        v-if="lastCreatedStageId"
        class="mb-3"
        density="comfortable"
        type="success"
        variant="tonal"
      >
        {{ t("Last created stage") }}: {{ lastCreatedStageId }}
      </v-alert>
      <div class="journey-inline-form">
        <v-row dense>
          <v-col cols="12" md="8">
            <v-text-field
              v-model="stageForm.title"
              :disabled="!canManage || savingStage || Boolean(structureErrorMessage)"
              :label="t('Stage title')"
              density="compact"
              variant="outlined"
              hide-details="auto"
            />
          </v-col>
          <v-col cols="12" md="4">
            <v-text-field
              v-model.number="stageForm.position"
              :disabled="!canManage || savingStage || Boolean(structureErrorMessage)"
              :label="t('Order')"
              min="0"
              type="number"
              density="compact"
              variant="outlined"
              hide-details="auto"
            />
          </v-col>
          <v-col cols="12">
            <v-textarea
              v-model="stageForm.description"
              :disabled="!canManage || savingStage || Boolean(structureErrorMessage)"
              :label="t('Description')"
              rows="2"
              density="compact"
              variant="outlined"
              hide-details="auto"
            />
          </v-col>
        </v-row>
        <div class="d-flex justify-end mt-3">
          <v-btn
            v-if="canManage"
            color="primary"
            :disabled="!canAddStage || savingStage"
            :loading="savingStage"
            @click="$emit('addStage')"
          >
            {{ t("Add stage") }}
          </v-btn>
        </div>
      </div>

      <v-progress-linear
        v-if="structurePending"
        class="my-3"
        color="primary"
        indeterminate
      />
      <DiscipleshipStagesTable v-else :stages="stages" />
    </AdminSection>

    <AdminSection
      :title="t('Journey task')"
      :description="t('Tasks store only reference type and reference id.')"
      :level="3"
    >
      <div class="journey-inline-form">
        <v-row dense>
          <v-col cols="12" md="8">
            <v-text-field
              v-model="taskForm.title"
              :disabled="!canManage || savingTask || Boolean(structureErrorMessage)"
              :label="t('Task title')"
              density="compact"
              variant="outlined"
              hide-details="auto"
            />
          </v-col>
          <v-col cols="12" md="4">
            <v-text-field
              v-model.number="taskForm.position"
              :disabled="!canManage || savingTask || Boolean(structureErrorMessage)"
              :label="t('Order')"
              min="0"
              type="number"
              density="compact"
              variant="outlined"
              hide-details="auto"
            />
          </v-col>
          <v-col cols="12" md="6">
            <v-select
              v-model="taskForm.stageId"
              :disabled="!canManage || savingTask || Boolean(structureErrorMessage)"
              :label="t('discipleship.stage')"
              :items="stageOptions"
              density="compact"
              variant="outlined"
              hide-details="auto"
            />
          </v-col>
          <v-col cols="12" md="6">
            <v-select
              v-model="taskForm.referenceType"
              :disabled="!canManage || savingTask || Boolean(structureErrorMessage)"
              :label="t('Reference type')"
              :items="taskReferenceTypeItems"
              density="compact"
              variant="outlined"
              hide-details="auto"
            />
          </v-col>
          <v-col cols="12" md="8">
            <v-text-field
              v-model="taskForm.referenceId"
              :disabled="!canManage || savingTask || Boolean(structureErrorMessage)"
              :label="t('Reference ID')"
              density="compact"
              variant="outlined"
              hide-details="auto"
            />
          </v-col>
          <v-col cols="12" md="4">
            <v-switch
              v-model="taskForm.required"
              :disabled="!canManage || savingTask || Boolean(structureErrorMessage)"
              :label="t('Required')"
              color="primary"
              density="compact"
              hide-details
            />
          </v-col>
          <v-col cols="12">
            <v-textarea
              v-model="taskForm.description"
              :disabled="!canManage || savingTask || Boolean(structureErrorMessage)"
              :label="t('Description')"
              rows="2"
              density="compact"
              variant="outlined"
              hide-details="auto"
            />
          </v-col>
        </v-row>
        <div class="d-flex justify-end mt-3">
          <v-btn
            v-if="canManage"
            color="primary"
            :disabled="!canAddTask || savingTask"
            :loading="savingTask"
            @click="$emit('addTask')"
          >
            {{ t("Add task") }}
          </v-btn>
        </div>
      </div>

      <DiscipleshipTasksTable
        v-if="!structurePending"
        :stages="stages"
        :tasks="tasks"
      />
    </AdminSection>
  </div>
</template>

<style scoped>
/* Each add form is an inset group above the table it adds to. */
.journey-inline-form {
  padding: var(--mbc-space-lg);
  border-radius: var(--mbc-radius-md);
  background: var(--mbc-surface-subtle);
}
</style>
