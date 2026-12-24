<script setup lang="ts">
import type {
  ReadingPlanAssignment,
  ReadingPlanAssignmentCreateRequest,
  ReadingPlanAssignmentStatus
} from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import {
  personNameOrShort,
  usePersonNames
} from "@/core/query/use_admin_name_options";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminMemberPicker from "@/core/ui/AdminMemberPicker.vue";
import AdminMobileDataRow from "@/core/ui/AdminMobileDataRow.vue";
import AdminRefreshAlert from "@/core/ui/AdminRefreshAlert.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";
import { readingPlanLabel } from "../reading_plan_presenters";

type AssignmentFilters = {
  status: ReadingPlanAssignmentStatus | "";
  userType: "member" | "external" | "";
  userId: string;
};

const props = defineProps<{
  filterState: AdminFilterBarState;
  assignmentFilters: AssignmentFilters;
  assignmentForm: ReadingPlanAssignmentCreateRequest;
  assignments: ReadingPlanAssignment[];
  assignmentSourceTypeItems: unknown[];
  assignmentStatusItems: unknown[];
  assignmentUserTypeItems: unknown[];
  commandErrorMessage: string;
  errorMessage: string;
  canCreateAssignment: boolean;
  canManage: boolean;
  /** `users:read`: members are picked by name; without it they cannot be picked. */
  canPickMember: boolean;
  hasSelectedPlan: boolean;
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
  <div class="mt-4">
    <AdminFilterBar class="mb-3" :state="filterState">
      <template #heading>
        <div class="text-subtitle-2">{{ t("readingPlans.assignmentsTab") }}</div>
      </template>
      <v-select
        v-model="assignmentFilters.status"
        class="admin-filter-control"
        :items="assignmentStatusItems"
        :label="t('Status')"
        density="compact"
        variant="outlined"
        hide-details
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
                <th>{{ t("Source") }}</th>
                <th>{{ t("Status") }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="!loading && assignments.length === 0">
                <td colspan="3">{{ t("No assignments yet.") }}</td>
              </tr>
              <tr v-for="assignment in assignments" :key="assignment.id">
                <td>{{ assignedPerson(assignment) }}</td>
                <td>{{ readingPlanLabel(t, "source", assignment.sourceType) }}</td>
                <td>{{ readingPlanLabel(t, "assignmentStatus", assignment.status) }}</td>
              </tr>
            </tbody>
          </v-table>
        </template>
        <template #mobile>
          <div v-if="!loading && assignments.length === 0" class="text-medium-emphasis py-4">
            {{ t("No assignments yet.") }}
          </div>
          <AdminMobileDataRow
            v-for="assignment in assignments"
            :key="assignment.id"
          >
            <strong>{{ assignedPerson(assignment) }}</strong>
            <span>{{ readingPlanLabel(t, "source", assignment.sourceType) }}</span>
            <template #trailing>
              <v-chip size="small">{{ readingPlanLabel(t, "assignmentStatus", assignment.status) }}</v-chip>
            </template>
          </AdminMobileDataRow>
        </template>
      </AdminResponsiveTable>

      <v-row v-if="canManage && hasSelectedPlan" class="mt-4" dense>
      <v-col cols="12" md="3">
        <v-select
          v-model="assignmentForm.userType"
          :label="t('User type')"
          :items="assignmentUserTypeItems"
          :disabled="saving"
          density="compact"
          variant="outlined"
        />
      </v-col>
      <v-col cols="12" md="4">
        <AdminMemberPicker
          v-if="assignmentForm.userType === 'member'"
          v-model="assignmentForm.userId"
          :enabled="canPickMember"
          :label="t('readingPlans.assignMember')"
          :disabled="saving"
          explain-when-hidden
        />
        <v-text-field
          v-else
          v-model="assignmentForm.userId"
          :label="t('readingPlans.installationId')"
          :hint="t('readingPlans.installationIdHint')"
          :disabled="saving"
          density="compact"
          variant="outlined"
        />
      </v-col>
      <v-col cols="12" md="3">
        <v-select
          v-model="assignmentForm.sourceType"
          :label="t('Source')"
          :items="assignmentSourceTypeItems"
          :disabled="saving"
          density="compact"
          variant="outlined"
        />
      </v-col>
      <v-col cols="12" md="2">
        <v-btn
          block
          color="primary"
          :disabled="!canCreateAssignment || saving"
          :loading="saving"
          @click="$emit('assign')"
        >
          {{ t("Assign") }}
        </v-btn>
      </v-col>
      </v-row>
    </AdminDataState>
  </div>
</template>
