<script setup lang="ts">
import AdminPageHeader from "@/core/ui/AdminPageHeader.vue";
import AdminUnsavedChangesDialog from "@/core/ui/AdminUnsavedChangesDialog.vue";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";

import ReadingPlanActions from "../components/ReadingPlanActions.vue";
import ReadingPlanAssignmentsPanel from "../components/ReadingPlanAssignmentsPanel.vue";
import ReadingPlanDaysPanel from "../components/ReadingPlanDaysPanel.vue";
import ReadingPlanEditorFields from "../components/ReadingPlanEditorFields.vue";
import ReadingPlanFiltersCard from "../components/ReadingPlanFiltersCard.vue";
import ReadingPlanLibraryPanel from "../components/ReadingPlanLibraryPanel.vue";
import { useReadingPlansPage } from "../composables/use_reading_plans_page";
import {
  readingPlanLabel,
  readingPlanStatusTone
} from "../reading_plan_presenters";

const {
  activePanel,
  assignmentErrorMessage,
  assignmentErrors,
  assignmentFilterState,
  assignmentFilters,
  assignmentForm,
  assignmentPages,
  assignmentStatusItems,
  assignments,
  assignmentsErrorMessage,
  assignmentsQuery,
  assignmentsRefreshErrorMessage,
  assignPlan,
  canManage,
  canPickMember,
  changePlanStatus,
  createAssignmentMutation,
  daysErrorMessage,
  daysQuery,
  daysReady,
  daysRefreshErrorMessage,
  editor,
  filters,
  localeItems,
  newPlan,
  planAssignable,
  planEditable,
  planErrorMessage,
  planErrors,
  planFilterState,
  planForm,
  planPages,
  plans,
  plansErrorMessage,
  plansQuery,
  plansRefreshErrorMessage,
  planStatusItems,
  planStructureLocked,
  planVisibilityItems,
  publishPlan,
  savePlan,
  savePlanMutation,
  schedule: { changeRange, layOut, range, waiting },
  selectedPlan,
  selectPlan,
  t
} = useReadingPlansPage();
</script>

<template>
  <div>
    <AdminPageHeader
      :title="t('Reading plans')"
      :subtitle="t('Manage church reading plans, scripture references, and assignments.')"
    >
      <template #actions>
        <v-btn
          v-if="canManage"
          color="primary"
          prepend-icon="mdi-plus"
          @click="newPlan"
        >
          {{ t("New reading plan") }}
        </v-btn>
      </template>
    </AdminPageHeader>

    <div class="plans-layout mt-6">
      <v-card class="plans-layout__list">
        <ReadingPlanFiltersCard
          v-model="filters"
          class="pa-4"
          :status-items="planStatusItems"
          :visibility-items="[{ title: t('common.all'), value: '' }, ...planVisibilityItems]"
          :locale-items="localeItems"
          :filter-state="planFilterState"
        />
        <v-divider />
        <ReadingPlanLibraryPanel
          :filter-state="planFilterState"
          :plans="plans"
          :selected-plan-id="selectedPlan?.id ?? null"
          :pending="plansQuery.isPending.value"
          :fetching="plansQuery.isFetching.value"
          :error-message="plansErrorMessage"
          :refresh-error-message="plansRefreshErrorMessage"
          :pages="planPages"
          @retry="plansQuery.refetch()"
          @select="selectPlan"
        />
      </v-card>

      <v-card class="plans-layout__editor">
        <div class="plans-editor__header">
          <AdminPanelHeader
            :title="selectedPlan?.title || t('New reading plan')"
          >
            <template v-if="selectedPlan" #actions>
              <AdminStatusBadge
                :label="readingPlanLabel(t, 'status', selectedPlan.status)"
                :tone="readingPlanStatusTone(selectedPlan.status)"
              />
            </template>
          </AdminPanelHeader>
        </div>

        <v-tabs
          v-if="selectedPlan"
          v-model="activePanel"
          class="plans-editor__tabs"
          density="compact"
          mandatory
        >
          <v-tab value="plan">{{ t("Reading plan") }}</v-tab>
          <v-tab value="assignments">{{ t("readingPlans.assignmentsTab") }}</v-tab>
        </v-tabs>
        <v-divider v-if="selectedPlan" />

        <div class="plans-editor__body">
          <template v-if="activePanel === 'plan'">
            <ReadingPlanEditorFields
              :form="planForm"
              :range="range"
              :visibility-items="planVisibilityItems"
              :locale-items="localeItems"
              :errors="planErrors"
              :disabled="!planEditable || savePlanMutation.isPending.value"
              :structure-locked="planStructureLocked"
              @change-range="changeRange"
            />
            <ReadingPlanDaysPanel
              class="mt-4"
              :days="planForm.days"
              :editable="planEditable && !planStructureLocked && !savePlanMutation.isPending.value"
              :waiting="waiting"
              :error-message="daysErrorMessage"
              :refresh-error-message="daysRefreshErrorMessage"
              :pending="Boolean(selectedPlan) && daysQuery.isPending.value"
              @lay-out="layOut"
              @retry="daysQuery.refetch()"
            />
            <ReadingPlanActions
              :plan="selectedPlan"
              :day-count="planForm.days.length"
              :error-message="planErrorMessage"
              :can-manage="canManage"
              :ready="daysReady"
              :saving="savePlanMutation.isPending.value"
              @save="savePlan"
              @publish="publishPlan"
              @change-status="changePlanStatus"
            />
          </template>

          <ReadingPlanAssignmentsPanel
            v-else
            :assignment-filters="assignmentFilters"
            :assignment-form="assignmentForm"
            :assignments="assignments"
            :assignment-status-items="assignmentStatusItems"
            :command-error-message="assignmentErrorMessage"
            :error-message="assignmentsErrorMessage"
            :refresh-error-message="assignmentsRefreshErrorMessage"
            :errors="assignmentErrors"
            :plan-assignable="planAssignable"
            :can-pick-member="canPickMember"
            :can-manage="canManage"
            :loading="assignmentsQuery.isFetching.value"
            :pending="Boolean(selectedPlan) && assignmentsQuery.isPending.value"
            :saving="createAssignmentMutation.isPending.value"
            :filter-state="assignmentFilterState"
            :pages="assignmentPages"
            @assign="assignPlan"
            @retry="assignmentsQuery.refetch()"
          />
        </div>
      </v-card>
    </div>
    <AdminUnsavedChangesDialog :guard="editor" />
  </div>
</template>

<style scoped>
.plans-layout {
  display: grid;
  grid-template-columns: minmax(300px, 1fr) minmax(0, 2fr);
  align-items: start;
  gap: var(--mbc-space-lg);
}

/* Card padding 20, 16 on phones; the title row sits 16 above the content. */
.plans-editor__header {
  padding: calc(var(--mbc-space-lg) + var(--mbc-space-xs));
  padding-bottom: 0;
}

.plans-editor__body {
  padding: var(--mbc-space-lg) calc(var(--mbc-space-lg) + var(--mbc-space-xs))
    calc(var(--mbc-space-lg) + var(--mbc-space-xs));
}

.plans-editor__tabs {
  padding-inline: var(--mbc-space-sm);
}

@media (max-width: 1279px) {
  .plans-layout {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 599px) {
  .plans-editor__header,
  .plans-editor__body {
    padding-inline: var(--mbc-space-lg);
  }
}
</style>
