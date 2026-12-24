<script setup lang="ts">
import AdminPageHeader from "@/core/ui/AdminPageHeader.vue";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";

import { useDiscipleshipPageController } from "../composables/use_discipleship_page_controller";
import DiscipleshipAssignmentsPanel from "../components/DiscipleshipAssignmentsPanel.vue";
import DiscipleshipFiltersCard from "../components/DiscipleshipFiltersCard.vue";
import DiscipleshipJourneyCatalogCard from "../components/DiscipleshipJourneyCatalogCard.vue";
import DiscipleshipJourneyEditor from "../components/DiscipleshipJourneyEditor.vue";

const {
  activePanel,
  addStage,
  addTask,
  assignmentFilterState,
  journeyFilterState,
  assignmentCommandError,
  assignmentFilters,
  assignmentForm,
  assignments,
  assignmentsErrorMessage,
  assignmentsPending,
  assignmentsRefreshErrorMessage,
  assignmentSourceTypeItems,
  assignmentStatusItems,
  assignJourney,
  canAddStage,
  canAddTask,
  canCreateAssignment,
  canManage,
  canPickMember,
  canPickNewcomer,
  assigneeOptions,
  canSaveJourney,
  filters,
  hasSelectedJourney,
  journeyForm,
  journeyCommandError,
  journeyFilterStatusItems,
  journeyStatusItems,
  journeys,
  journeysFetching,
  journeysPending,
  listErrorMessage,
  listRefreshErrorMessage,
  lastCreatedStageId,
  newJourney,
  progressCommandError,
  progressCommandErrorAssignmentId,
  progressSaving,
  refreshAssignments,
  refreshJourneys,
  refreshStructure,
  saveJourney,
  savingAssignment,
  savingJourney,
  savingStage,
  savingTask,
  selectedJourney,
  selectJourney,
  stageForm,
  stages,
  structurePending,
  structureCommandError,
  structureErrorMessage,
  structureRefreshErrorMessage,
  t,
  taskForm,
  taskReferenceTypeItems,
  taskStatusItems,
  tasks,
  updateProgress
} = useDiscipleshipPageController();
</script>

<template>
  <div>
    <AdminPageHeader :title="t('nav.discipleship')" :subtitle="t('discipleship.subtitle')">
      <template #actions>
        <v-btn
          v-if="canManage"
          color="primary"
          prepend-icon="mdi-plus"
          @click="newJourney"
        >
          {{ t("New journey") }}
        </v-btn>
      </template>
    </AdminPageHeader>

    <div class="discipleship-page__layout mt-4">
      <v-card class="discipleship-page__catalog">
        <DiscipleshipFiltersCard
          v-model="filters"
          :status-items="journeyFilterStatusItems"
          :filter-state="journeyFilterState"
        />
        <v-divider />
        <DiscipleshipJourneyCatalogCard
          :error-message="listErrorMessage"
          :fetching="journeysFetching"
          :journeys="journeys"
          :pending="journeysPending"
          :refresh-error-message="listRefreshErrorMessage"
          :selected-journey-id="selectedJourney?.id ?? null"
          @retry="refreshJourneys"
          @select="selectJourney"
        />
      </v-card>

      <v-card class="discipleship-page__workspace">
        <div class="px-4 pt-5 pb-3">
          <AdminPanelHeader
            :title="selectedJourney?.title || t('Discipleship journey')"
            :subtitle="
              selectedJourney?.id ||
              t('Create a journey before adding stages, tasks, or assignments.')
            "
          />
        </div>
        <v-tabs v-model="activePanel" class="px-1" color="primary" mandatory>
          <v-tab value="journey">{{ t("Journey") }}</v-tab>
          <v-tab value="assignments">{{ t("discipleship.assignmentsTab") }}</v-tab>
        </v-tabs>
        <v-divider />
        <div class="pa-4">
          <DiscipleshipJourneyEditor
            v-if="activePanel === 'journey'"
            :can-add-stage="canAddStage"
            :can-add-task="canAddTask"
            :can-manage="canManage"
            :can-save-journey="canSaveJourney"
            :journey-command-error="journeyCommandError"
            :journey-form="journeyForm"
            :journey-status-items="journeyStatusItems"
            :last-created-stage-id="lastCreatedStageId"
            :saving-journey="savingJourney"
            :saving-stage="savingStage"
            :saving-task="savingTask"
            :stage-form="stageForm"
            :stages="stages"
            :structure-command-error="structureCommandError"
            :structure-error-message="structureErrorMessage"
            :task-form="taskForm"
            :structure-refresh-error-message="structureRefreshErrorMessage"
            :task-reference-type-items="taskReferenceTypeItems"
            :tasks="tasks"
            :structure-pending="structurePending"
            @add-stage="addStage"
            @add-task="addTask"
            @retry-structure="refreshStructure"
            @save-journey="saveJourney"
          />

          <DiscipleshipAssignmentsPanel
            v-else
            :assignment-filters="assignmentFilters"
            :assignment-form="assignmentForm"
            :assignments="assignments"
            :assignment-source-type-items="assignmentSourceTypeItems"
            :assignment-status-items="assignmentStatusItems"
            :can-create-assignment="canCreateAssignment"
            :can-manage="canManage"
            :can-pick-member="canPickMember"
            :can-pick-newcomer="canPickNewcomer"
            :assignee-options="assigneeOptions"
            :command-error-message="assignmentCommandError"
            :error-message="assignmentsErrorMessage"
            :has-selected-journey="hasSelectedJourney"
            :pending="assignmentsPending"
            :progress-error-message="progressCommandError"
            :progress-error-assignment-id="progressCommandErrorAssignmentId"
            :progress-saving="progressSaving"
            :saving="savingAssignment"
            :stages="stages"
            :refresh-error-message="assignmentsRefreshErrorMessage"
            :task-status-items="taskStatusItems"
            :tasks="tasks"
            :filter-state="assignmentFilterState"
            @assign="assignJourney"
            @retry="refreshAssignments"
            @update-progress="updateProgress"
          />
        </div>
      </v-card>
    </div>
  </div>
</template>

<style scoped>
/* The catalog beside the workspace on wide screens, above it on narrow ones. */
.discipleship-page__layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-items: start;
  gap: var(--mbc-space-2xl) var(--mbc-space-xl);
}

@media (min-width: 1280px) {
  .discipleship-page__layout {
    grid-template-columns: minmax(320px, 1fr) minmax(0, 2fr);
  }
}

.discipleship-page__catalog,
.discipleship-page__workspace {
  min-width: 0;
}
</style>
