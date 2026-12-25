<script setup lang="ts">
import type {
  DiscipleshipAssignment,
  DiscipleshipStage,
  DiscipleshipTask,
  DiscipleshipTaskStatus
} from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import AdminDrawerHeader from "@/core/ui/AdminDrawerHeader.vue";
import AdminResponsiveDrawer from "@/core/ui/AdminResponsiveDrawer.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import AdminUnsavedChangesDialog from "@/core/ui/AdminUnsavedChangesDialog.vue";
import {
  useDiscipleshipProgressDrafts,
  type DiscipleshipTaskDraft
} from "../composables/use_discipleship_progress_drafts";
import {
  discipleshipLabel,
  discipleshipTaskStatusTone
} from "../discipleship_presenters";

defineOptions({
  name: "DiscipleshipProgressDrawer"
});

const drawer = defineModel<boolean>({ required: true });

const props = defineProps<{
  assignment: DiscipleshipAssignment | null;
  canManage: boolean;
  errorMessage: string;
  saving: boolean;
  stages: DiscipleshipStage[];
  statusItems: unknown[];
  tasks: DiscipleshipTask[];
}>();

const emit = defineEmits<{
  save: [
    input: {
      assignmentId: string;
      taskId: string;
      status: DiscipleshipTaskStatus;
      note: string;
    }
  ];
}>();

const { t } = useI18n();
const { editor, isTaskDirty, taskRows } = useDiscipleshipProgressDrafts({
  drawer,
  assignment: () => props.assignment,
  tasks: () => props.tasks
});
const editorDrawer = editor.drawer;

function stageTitle(stageId: string | null) {
  if (!stageId) {
    return t("No stage");
  }
  return props.stages.find((stage) => stage.id === stageId)?.title ?? stageId;
}

function saveTask(task: DiscipleshipTask, draft: DiscipleshipTaskDraft) {
  if (
    !props.canManage ||
    props.saving ||
    !props.assignment ||
    !isTaskDirty(task.id, draft)
  ) {
    return;
  }
  emit("save", {
    assignmentId: props.assignment.id,
    taskId: task.id,
    status: draft.status,
    note: draft.note.trim()
  });
}
</script>

<template>
  <AdminResponsiveDrawer v-model="editorDrawer" :desktop-width="680">
    <div v-if="assignment" class="pa-6">
      <AdminDrawerHeader
        :title="t('Manage progress')"
        :subtitle="assignment.userId"
        :close-label="t('common.close')"
        @close="editorDrawer = false"
      />

      <div class="d-flex flex-wrap ga-2 mt-6">
        <v-chip size="small" variant="tonal">
          {{ discipleshipLabel(t, "source", assignment.sourceType) }}
        </v-chip>
        <v-chip size="small" variant="tonal">
          {{ assignment.assigneeName || t("common.notSet") }}
        </v-chip>
        <v-chip size="small" variant="tonal" class="admin-tabular">
          {{ assignment.completedTaskCount }}/{{ assignment.taskTotalCount }}
        </v-chip>
      </div>

      <v-alert
        v-if="errorMessage"
        class="mt-4"
        type="error"
        variant="tonal"
      >
        {{ errorMessage }}
      </v-alert>

      <v-alert v-if="tasks.length === 0" class="mt-5" type="info" variant="tonal">
        {{ t("No tasks yet.") }}
      </v-alert>

      <div v-for="row in taskRows" :key="row.task.id" class="mt-4">
        <v-card variant="outlined">
          <v-card-text class="pa-4 pa-sm-5">
            <div class="d-flex align-start justify-space-between ga-3">
              <div>
                <div class="font-weight-medium">{{ row.task.title }}</div>
                <div class="text-caption text-medium-emphasis mt-1">
                  {{ stageTitle(row.task.stageId) }}
                  <span> · {{ discipleshipLabel(t, "reference", row.task.referenceType) }}</span>
                  <span v-if="row.task.referenceId">
                    · {{ row.task.referenceId }}
                  </span>
                </div>
              </div>
              <div class="d-flex align-center flex-shrink-0 ga-2">
                <AdminStatusBadge
                  :label="discipleshipLabel(t, 'taskStatus', row.draft.status)"
                  :tone="discipleshipTaskStatusTone(row.draft.status)"
                />
                <v-chip v-if="row.task.required" size="small" variant="tonal">
                  {{ t("Required") }}
                </v-chip>
              </div>
            </div>

            <div
              v-if="row.task.description"
              class="text-medium-emphasis mt-3"
            >
              {{ row.task.description }}
            </div>

            <v-row class="mt-3" dense>
              <v-col cols="12" md="5">
                <v-select
                  v-model="row.draft.status"
                  :disabled="!canManage || saving"
                  :items="statusItems"
                  :label="t('Status')"
                  density="compact"
                  variant="outlined"
                  hide-details="auto"
                />
              </v-col>
              <v-col cols="12" md="7">
                <v-textarea
                  v-model="row.draft.note"
                  :disabled="!canManage || saving"
                  :label="t('Note')"
                  auto-grow
                  density="compact"
                  rows="1"
                  variant="outlined"
                  hide-details="auto"
                />
              </v-col>
              <v-col cols="12" class="d-flex justify-end">
                <v-btn
                  v-if="canManage"
                  :disabled="saving || !isTaskDirty(row.task.id, row.draft)"
                  :loading="saving"
                  variant="outlined"
                  @click="saveTask(row.task, row.draft)"
                >
                  {{ t("Save progress") }}
                </v-btn>
              </v-col>
            </v-row>
          </v-card-text>
        </v-card>
      </div>
    </div>
  </AdminResponsiveDrawer>
  <AdminUnsavedChangesDialog :guard="editor" />
</template>
