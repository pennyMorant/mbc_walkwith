<script setup lang="ts">
import { ref } from "vue";

import AdminPageHeader from "@/core/ui/AdminPageHeader.vue";
import AdminRefreshButton from "@/core/ui/AdminRefreshButton.vue";
import AdminUnsavedChangesDialog from "@/core/ui/AdminUnsavedChangesDialog.vue";

import ServingAssignmentsCard from "../components/ServingAssignmentsCard.vue";
import ServingAvailabilityPanel from "../components/ServingAvailabilityPanel.vue";
import ServingCheckInsPanel from "../components/ServingCheckInsPanel.vue";
import ServingSetupCard from "../components/ServingSetupCard.vue";
import { useServingPage } from "../composables/use_serving_page";

const workspaceTab = ref("availability");
const {
  activeMembers,
  assignmentFilterState,
  availabilityFilterState,
  checkInFilterState,
  assignmentDirectory,
  assignmentDirectoryQuery,
  assignmentErrors,
  assignmentFilters,
  assignmentForm,
  assignmentPages,
  assignments,
  assignmentsCommandErrorMessage,
  assignmentsErrorMessage,
  assignmentsQuery,
  assignmentsRefreshErrorMessage,
  availability,
  availabilityPages,
  availabilityCommandErrorMessage,
  availabilityErrors,
  availabilityErrorMessage,
  availabilityFilters,
  availabilityForm,
  availabilityQuery,
  availabilityRefreshErrorMessage,
  canManage,
  checkInErrors,
  checkInFilters,
  checkInForm,
  checkInNeedsReason,
  checkInDirectoryQuery,
  checkInPages,
  checkIns,
  checkInsCommandErrorMessage,
  checkInsErrorMessage,
  checkInsQuery,
  checkInsRefreshErrorMessage,
  createAssignment,
  createAssignmentMutation,
  createAvailability,
  createAvailabilityMutation,
  createRole,
  createRoleMutation,
  createTeam,
  createTeamMutation,
  editor,
  members,
  membersQuery,
  refreshAll,
  refreshAssignments,
  refreshAvailability,
  refreshCheckIns,
  refreshSetup,
  roleErrors,
  roleForm,
  roles,
  rolesQuery,
  saveCheckIn,
  successMessage,
  successVisible,
  setupCommandErrorMessage,
  setupErrorMessage,
  setupRefreshErrorMessage,
  t,
  teamErrors,
  teamForm,
  teams,
  teamsQuery,
  updateAssignmentMutation,
  updateAssignmentStatus,
  updateCheckInMutation,
  updateRoleMutation,
  updateRoleStatus,
  updateTeamMutation,
  updateTeamStatus
} = useServingPage();
</script>

<template>
  <div>
    <AdminPageHeader
      :title="t('Serving schedule')"
      :subtitle="t('Manage teams, roles, assignments, availability, and arrival status.')"
    >
      <template #actions>
        <AdminRefreshButton :label="t('common.refresh')" @refresh="refreshAll" />
      </template>
    </AdminPageHeader>

    <div class="serving-page__layout mt-4">
      <div class="serving-page__setup">
        <ServingSetupCard
          v-model:team-form="teamForm"
          v-model:role-form="roleForm"
          :teams="teams"
          :roles="roles"
          :error-message="setupErrorMessage"
          :refresh-error-message="setupRefreshErrorMessage"
          :command-error-message="setupCommandErrorMessage"
          :loading="teamsQuery.isPending.value || rolesQuery.isPending.value"
          :can-manage="canManage"
          :team-errors="teamErrors"
          :role-errors="roleErrors"
          :create-team-pending="createTeamMutation.isPending.value"
          :create-role-pending="createRoleMutation.isPending.value"
          :update-pending="
            updateTeamMutation.isPending.value || updateRoleMutation.isPending.value
          "
          @create-team="createTeam"
          @create-role="createRole"
          @update-team-status="updateTeamStatus"
          @update-role-status="updateRoleStatus"
          @retry="refreshSetup"
        />
      </div>

      <div class="serving-page__assignments">
        <ServingAssignmentsCard
          v-model:form="assignmentForm"
          v-model:filters="assignmentFilters"
          :assignments="assignments"
          :pages="assignmentPages"
          :members="activeMembers"
          :teams="teams"
          :roles="roles"
          :error-message="assignmentsErrorMessage"
          :refresh-error-message="assignmentsRefreshErrorMessage"
          :command-error-message="assignmentsCommandErrorMessage"
          :loading="
            assignmentsQuery.isPending.value ||
            membersQuery.isPending.value ||
            teamsQuery.isPending.value ||
            rolesQuery.isPending.value
          "
          :can-manage="canManage"
          :errors="assignmentErrors"
          :create-pending="createAssignmentMutation.isPending.value"
          :update-pending="updateAssignmentMutation.isPending.value"
          @create="createAssignment"
          :filter-state="assignmentFilterState"
          @retry="refreshAssignments"
          @update-status="updateAssignmentStatus"
        />
      </div>
    </div>

    <v-card class="mt-8">
      <v-tabs v-model="workspaceTab" class="px-1" color="primary">
        <v-tab value="availability">{{ t("Availability") }}</v-tab>
        <v-tab value="check-ins">{{ t("Arrival status") }}</v-tab>
      </v-tabs>
      <v-divider />
      <v-window v-model="workspaceTab">
        <v-window-item value="availability">
          <ServingAvailabilityPanel
            v-model:form="availabilityForm"
            v-model:filters="availabilityFilters"
            :records="availability"
            :pages="availabilityPages"
            :members="members"
            :selectable-members="activeMembers"
            :error-message="availabilityErrorMessage"
            :refresh-error-message="availabilityRefreshErrorMessage"
            :command-error-message="availabilityCommandErrorMessage"
            :loading="
              availabilityQuery.isPending.value || membersQuery.isPending.value
            "
            :can-manage="canManage"
            :errors="availabilityErrors"
            :create-pending="createAvailabilityMutation.isPending.value"
            @create="createAvailability"
            :filter-state="availabilityFilterState"
            @retry="refreshAvailability"
          />
        </v-window-item>
        <v-window-item value="check-ins">
          <ServingCheckInsPanel
            v-model:form="checkInForm"
            v-model:filters="checkInFilters"
            :records="checkIns"
            :pages="checkInPages"
            :assignments="assignmentDirectory"
            :members="members"
            :error-message="checkInsErrorMessage"
            :refresh-error-message="checkInsRefreshErrorMessage"
            :command-error-message="checkInsCommandErrorMessage"
            :loading="
              checkInsQuery.isPending.value ||
              assignmentDirectoryQuery.isPending.value ||
              checkInDirectoryQuery.isPending.value ||
              membersQuery.isPending.value
            "
            :can-manage="canManage"
            :errors="checkInErrors"
            :needs-reason="checkInNeedsReason"
            :save-pending="updateCheckInMutation.isPending.value"
            @save="saveCheckIn"
            :filter-state="checkInFilterState"
            @retry="refreshCheckIns"
          />
        </v-window-item>
      </v-window>
    </v-card>

    <AdminUnsavedChangesDialog :guard="editor" />
    <v-snackbar v-model="successVisible" color="success" timeout="2600">
      {{ successMessage }}
    </v-snackbar>
  </div>
</template>

<style scoped>
/* Teams and roles beside the assignments on wide screens, above them on narrow ones. */
.serving-page__layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-items: start;
  gap: var(--mbc-space-2xl) var(--mbc-space-xl);
}

@media (min-width: 1280px) {
  .serving-page__layout {
    grid-template-columns: minmax(320px, 1fr) minmax(0, 2fr);
  }
}

.serving-page__setup,
.serving-page__assignments {
  min-width: 0;
}
</style>
