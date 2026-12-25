<script setup lang="ts">
import AdminPageHeader from "@/core/ui/AdminPageHeader.vue";
import AdminUnsavedChangesDialog from "@/core/ui/AdminUnsavedChangesDialog.vue";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";

import ReadingPlanAssignmentsPanel from "../components/ReadingPlanAssignmentsPanel.vue";
import ReadingPlanDaysPanel from "../components/ReadingPlanDaysPanel.vue";
import ReadingPlanEditorFields from "../components/ReadingPlanEditorFields.vue";
import ReadingPlanFiltersCard from "../components/ReadingPlanFiltersCard.vue";
import ReadingPlanLibraryPanel from "../components/ReadingPlanLibraryPanel.vue";
import { useReadingPlansPage } from "../composables/use_reading_plans_page";
import {
  readingPlanLabel,
  readingPlanLabelItems,
  readingPlanStatusTone
} from "../reading_plan_presenters";

const {
  activePanel,
  allowedPlanStatuses,
  assignmentFilterState,
  planFilterState,
  assignPlan,
  assignmentErrorMessage,
  assignmentErrors,
  assignmentFilters,
  assignmentForm,
  assignmentPages,
  assignments,
  assignmentsErrorMessage,
  assignmentsQuery,
  assignmentsRefreshErrorMessage,
  assignmentSourceTypeItems,
  assignmentStatusItems,
  assignmentUserTypeItems,
  canPickMember,
  canManage,
  createAssignmentMutation,
  dayErrorMessage,
  dayErrors,
  dayForm,
  daysEditable,
  days,
  daysErrorMessage,
  daysQuery,
  daysRefreshErrorMessage,
  editor,
  filters,
  localeItems,
  newPlan,
  planAssignable,
  planContentLocked,
  planErrorMessage,
  planErrors,
  planForm,
  planPages,
  plans,
  plansErrorMessage,
  plansQuery,
  plansRefreshErrorMessage,
  planStructureLocked,
  readingPlanStatusOptions,
  readingPlanVisibilityOptions,
  saveDay,
  savePlan,
  savePlanMutation,
  selectedPlan,
  selectPlan,
  t,
  upsertDayMutation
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
          :status-items="readingPlanLabelItems(t, 'status', readingPlanStatusOptions, t('common.all'))"
          :visibility-items="readingPlanLabelItems(t, 'visibility', readingPlanVisibilityOptions, t('common.all'))"
          :locale-items="localeItems"
          :filter-state="planFilterState"
        />
        <v-divider />
        <ReadingPlanLibraryPanel
          :plans="plans"
          :selected-plan-id="selectedPlan?.id ?? null"
          :pending="plansQuery.isPending.value"
          :fetching="plansQuery.isFetching.value"
          :error-message="plansErrorMessage"
          :refresh-error-message="plansRefreshErrorMessage"
          :has-more="planPages.hasMore.value"
          :loading-more="planPages.loadingMore.value"
          @load-more="planPages.loadMore"
          @retry="plansQuery.refetch()"
          @select="selectPlan"
        />
      </v-card>

      <v-card class="plans-layout__editor">
        <div class="plans-editor__header">
          <AdminPanelHeader
            :title="selectedPlan?.title || t('Reading plan')"
            :subtitle="t('Scripture text stays in the App local Bible data.')"
          >
            <template v-if="selectedPlan" #actions>
              <AdminStatusBadge
                :label="readingPlanLabel(t, 'status', selectedPlan.status)"
                :tone="readingPlanStatusTone(selectedPlan.status)"
              />
            </template>
          </AdminPanelHeader>
        </div>

        <div class="plans-editor__body">
          <v-alert
            v-if="planErrorMessage"
            type="error"
            variant="tonal"
            class="mb-4"
          >
            {{ planErrorMessage }}
          </v-alert>
          <ReadingPlanEditorFields
            v-model="planForm"
            :status-items="readingPlanLabelItems(t, 'status', allowedPlanStatuses)"
            :visibility-items="readingPlanLabelItems(t, 'visibility', readingPlanVisibilityOptions)"
            :locale-items="localeItems"
            :can-manage="canManage"
            :errors="planErrors"
            :content-locked="planContentLocked"
            :structure-locked="planStructureLocked"
            :saving="savePlanMutation.isPending.value"
            @save="savePlan"
          />
        </div>

        <v-tabs v-model="activePanel" class="plans-editor__tabs" density="compact" mandatory>
          <v-tab value="days">{{ t("Plan days") }}</v-tab>
          <v-tab value="assignments">{{ t("readingPlans.assignmentsTab") }}</v-tab>
        </v-tabs>
        <v-divider />

        <div class="plans-editor__body">
          <ReadingPlanDaysPanel
            v-if="activePanel === 'days'"
            :can-manage="canManage"
            :days-editable="daysEditable"
            :errors="dayErrors"
            :command-error-message="dayErrorMessage"
            :days="days"
            :day-form="dayForm"
            :error-message="daysErrorMessage"
            :refresh-error-message="daysRefreshErrorMessage"
            :has-selected-plan="Boolean(selectedPlan)"
            :loading="daysQuery.isFetching.value"
            :pending="Boolean(selectedPlan) && daysQuery.isPending.value"
            :saving="upsertDayMutation.isPending.value"
            @retry="daysQuery.refetch()"
            @save-day="saveDay"
          />

          <ReadingPlanAssignmentsPanel
            v-else
            :assignment-filters="assignmentFilters"
            :assignment-form="assignmentForm"
            :assignments="assignments"
            :assignment-source-type-items="assignmentSourceTypeItems"
            :assignment-status-items="assignmentStatusItems"
            :assignment-user-type-items="assignmentUserTypeItems"
            :command-error-message="assignmentErrorMessage"
            :error-message="assignmentsErrorMessage"
            :refresh-error-message="assignmentsRefreshErrorMessage"
            :errors="assignmentErrors"
            :plan-assignable="planAssignable"
            :can-pick-member="canPickMember"
            :can-manage="canManage"
            :has-selected-plan="Boolean(selectedPlan)"
            :loading="assignmentsQuery.isFetching.value"
            :pending="Boolean(selectedPlan) && assignmentsQuery.isPending.value"
            :saving="createAssignmentMutation.isPending.value"
            :filter-state="assignmentFilterState"
            :has-more="assignmentPages.hasMore.value"
            :loading-more="assignmentPages.loadingMore.value"
            @load-more="assignmentPages.loadMore"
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
