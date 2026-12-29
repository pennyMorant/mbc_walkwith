<script setup lang="ts">
import type {
  ReadingPlanAssignment,
  ReadingPlanAssignmentStatus
} from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import {
  personNameOrShort,
  usePersonNames
} from "@/core/query/use_admin_name_options";
import type { ListPages } from "@/core/query/use_paged_list_query";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
import AdminLoadMore from "@/core/ui/AdminLoadMore.vue";
import AdminMemberPicker from "@/core/ui/AdminMemberPicker.vue";
import AdminMobileDataRow from "@/core/ui/AdminMobileDataRow.vue";
import AdminRefreshAlert from "@/core/ui/AdminRefreshAlert.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";
import type { FormErrors } from "@/core/ui/use_form_check";
import {
  readingPlanAssignmentStatusTone,
  readingPlanLabel
} from "../reading_plan_presenters";

type AssignmentFilters = {
  status: ReadingPlanAssignmentStatus | "";
};

const props = defineProps<{
  pages: ListPages;
  filterState: AdminFilterBarState;
  assignmentFilters: AssignmentFilters;
  assignmentForm: { userId: string };
  assignments: ReadingPlanAssignment[];
  assignmentStatusItems: unknown[];
  commandErrorMessage: string;
  errorMessage: string;
  errors: FormErrors<"userId">;
  /** Only a published plan can be assigned. */
  planAssignable: boolean;
  canManage: boolean;
  /** `users:read`: members are picked by name; without it they cannot be picked. */
  canPickMember: boolean;
  loading: boolean;
  pending: boolean;
  refreshErrorMessage: string;
  saving: boolean;
}>();

defineEmits<{
  assign: [];
  retry: [];
}>();

const { t } = useI18n();

// Assignments name their member only by id; App installations have no name.
const memberNames = usePersonNames(
  "members",
  () => props.canPickMember,
  () =>
    props.assignments
      .filter((assignment) => assignment.userType === "member")
      .map((assignment) => assignment.userId)
);

function assignedPerson(assignment: ReadingPlanAssignment) {
  return assignment.userType === "member"
    ? personNameOrShort(t, memberNames.value, assignment.userId)
    : personNameOrShort(t, new Map(), assignment.userId, "installation");
}
</script>

<template>
  <div>
    <AdminFilterBar class="mb-3" :state="filterState">
      <AdminFilterSelect
        v-model="assignmentFilters.status"
        :items="assignmentStatusItems"
        :label="t('Status')"
      />
    </AdminFilterBar>

    <AdminRefreshAlert
      class="mb-4"
      :message="refreshErrorMessage"
      :retry-label="t('common.refresh')"
      @retry="$emit('retry')"
    />
    <v-alert
      v-if="commandErrorMessage"
      type="error"
      variant="tonal"
      class="mb-4"
    >
      {{ commandErrorMessage }}
    </v-alert>

    <AdminDataState
      :pending="pending"
      :error-message="errorMessage"
      :empty="false"
      empty-title=""
      :retry-label="t('common.refresh')"
      @retry="$emit('retry')"
    >
      <v-progress-linear v-if="loading" indeterminate color="primary" />
      <AdminResponsiveTable>
        <template #desktop>
          <v-table density="compact" hover>
            <thead>
              <tr>
                <th>{{ t("User") }}</th>
                <th>{{ t("Status") }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="!loading && assignments.length === 0">
                <td colspan="2" class="plan-assignments__empty">{{ t("No assignments yet.") }}</td>
              </tr>
              <tr v-for="assignment in assignments" :key="assignment.id">
                <td class="font-weight-medium">{{ assignedPerson(assignment) }}</td>
                <td>
                  <AdminStatusBadge
                    :label="readingPlanLabel(t, 'assignmentStatus', assignment.status)"
                    :tone="readingPlanAssignmentStatusTone(assignment.status)"
                  />
                </td>
              </tr>
            </tbody>
          </v-table>
        </template>
        <template #mobile>
          <div v-if="!loading && assignments.length === 0" class="plan-assignments__empty py-4">
            {{ t("No assignments yet.") }}
          </div>
          <AdminMobileDataRow
            v-for="assignment in assignments"
            :key="assignment.id"
          >
            <strong>{{ assignedPerson(assignment) }}</strong>
            <template #trailing>
              <div>
                <AdminStatusBadge
                  :label="readingPlanLabel(t, 'assignmentStatus', assignment.status)"
                  :tone="readingPlanAssignmentStatusTone(assignment.status)"
                />
              </div>
            </template>
          </AdminMobileDataRow>
        </template>
      </AdminResponsiveTable>
      <AdminLoadMore :pages="pages" />

      <div v-if="canManage" class="plan-assignments__form mt-4">
        <AdminMemberPicker
          v-model="assignmentForm.userId"
          :enabled="canPickMember"
          :label="t('readingPlans.assignMember')"
          :error-messages="errors.userId"
          :disabled="saving"
          explain-when-hidden
        />
        <v-btn
          variant="outlined"
          :disabled="!planAssignable || saving"
          :loading="saving"
          @click="$emit('assign')"
        >
          {{ t("Assign") }}
        </v-btn>
      </div>
    </AdminDataState>
  </div>
</template>

<style scoped>
.plan-assignments__empty {
  color: var(--mbc-text-2);
}

/* The new-assignment field is an inset group under the table. */
.plan-assignments__form {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: var(--mbc-space-md);
  align-items: start;
  padding: var(--mbc-space-lg) var(--mbc-space-lg) var(--mbc-space-xs);
  border-radius: var(--mbc-radius-md);
  background: var(--mbc-surface-subtle);
}
</style>
