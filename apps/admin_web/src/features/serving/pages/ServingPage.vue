<script setup lang="ts">
import { ref } from "vue";

import AdminPageHeader from "@/core/ui/AdminPageHeader.vue";
import AdminRefreshButton from "@/core/ui/AdminRefreshButton.vue";
import AdminUnsavedChangesDialog from "@/core/ui/AdminUnsavedChangesDialog.vue";

import ServingAssignmentDialog from "../components/ServingAssignmentDialog.vue";
import ServingAssignmentsCard from "../components/ServingAssignmentsCard.vue";
import ServingAvailabilityDialog from "../components/ServingAvailabilityDialog.vue";
import ServingAvailabilityPanel from "../components/ServingAvailabilityPanel.vue";
import ServingCheckInDialog from "../components/ServingCheckInDialog.vue";
import ServingCheckInsPanel from "../components/ServingCheckInsPanel.vue";
import ServingRoleDialog from "../components/ServingRoleDialog.vue";
import ServingSetupCard from "../components/ServingSetupCard.vue";
import ServingTeamDialog from "../components/ServingTeamDialog.vue";
import { useServingPage } from "../composables/use_serving_page";

const workspaceTab = ref("availability");
const {
  activeMembers,
  assignmentCreateErrorMessage,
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
  closeDialog,
  dialog,
  openDialog,
  roleCreateErrorMessage,
  teamCreateErrorMessage,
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
        <v-btn
          v-if="canManage"
          color="primary"
          prepend-icon="mdi-plus"
          @click="openDialog('assignment')"
        >
          {{ t("Create assignment") }}
        </v-btn>
      </template>
    </AdminPageHeader>

    <div class="serving-page__layout mt-4">
      <div class="serving-page__assignments">
        <ServingAssignmentsCard
          v-model:filters="assignmentFilters"
          :assignments="assignments"
          :pages="assignmentPages"
          :error-message="assignmentsErrorMessage"
          :refresh-error-message="assignmentsRefreshErrorMessage"
          :command-error-message="assignmentsCommandErrorMessage"
          :loading="assignmentsQuery.isPending.value"
          :can-manage="canManage"
          :update-pending="updateAssignmentMutation.isPending.value"
          :filter-state="assignmentFilterState"
          @retry="refreshAssignments"
          @update-status="updateAssignmentStatus"
        />
      </div>

      <div class="serving-page__setup">
        <ServingSetupCard
          :teams="teams"
          :roles="roles"
          :error-message="setupErrorMessage"
          :refresh-error-message="setupRefreshErrorMessage"
          :command-error-message="setupCommandErrorMessage"
          :loading="teamsQuery.isPending.value || rolesQuery.isPending.value"
          :can-manage="canManage"
          :update-pending="
            updateTeamMutation.isPending.value || updateRoleMutation.isPending.value
          "
          @create-team="openDialog('team')"
          @create-role="openDialog('role')"
          @update-team-status="updateTeamStatus"
          @update-role-status="updateRoleStatus"
          @retry="refreshSetup"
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
            v-model:filters="availabilityFilters"
            :records="availability"
            :pages="availabilityPages"
            :members="members"
            :error-message="availabilityErrorMessage"
            :refresh-error-message="availabilityRefreshErrorMessage"
            :loading="
              availabilityQuery.isPending.value || membersQuery.isPending.value
            "
            :can-manage="canManage"
            @create="openDialog('availability')"
            :filter-state="availabilityFilterState"
            @retry="refreshAvailability"
          />
        </v-window-item>
        <v-window-item value="check-ins">
          <ServingCheckInsPanel
            v-model:filters="checkInFilters"
            :records="checkIns"
            :pages="checkInPages"
            :assignments="assignmentDirectory"
            :members="members"
            :error-message="checkInsErrorMessage"
            :refresh-error-message="checkInsRefreshErrorMessage"
            :loading="
              checkInsQuery.isPending.value ||
              assignmentDirectoryQuery.isPending.value ||
              checkInDirectoryQuery.isPending.value ||
              membersQuery.isPending.value
            "
            :can-manage="canManage"
            @create="openDialog('checkIn')"
            :filter-state="checkInFilterState"
            @retry="refreshCheckIns"
          />
        </v-window-item>
      </v-window>
    </v-card>

    <ServingTeamDialog
      v-model="teamForm"
      :open="dialog === 'team'"
      :pending="createTeamMutation.isPending.value"
      :errors="teamErrors"
      :error-message="teamCreateErrorMessage"
      @close="closeDialog"
      @save="createTeam"
    />
    <ServingRoleDialog
      v-model="roleForm"
      :teams="teams"
      :open="dialog === 'role'"
      :pending="createRoleMutation.isPending.value"
      :errors="roleErrors"
      :error-message="roleCreateErrorMessage"
      @close="closeDialog"
      @save="createRole"
    />
    <ServingAssignmentDialog
      v-model="assignmentForm"
      :teams="teams"
      :roles="roles"
      :members="activeMembers"
      :open="dialog === 'assignment'"
      :pending="createAssignmentMutation.isPending.value"
      :errors="assignmentErrors"
      :error-message="assignmentCreateErrorMessage"
      @close="closeDialog"
      @save="createAssignment"
    />
    <ServingAvailabilityDialog
      v-model="availabilityForm"
      :members="activeMembers"
      :open="dialog === 'availability'"
      :pending="createAvailabilityMutation.isPending.value"
      :errors="availabilityErrors"
      :error-message="availabilityCommandErrorMessage"
      @close="closeDialog"
      @save="createAvailability"
    />
    <ServingCheckInDialog
      v-model="checkInForm"
      :assignments="assignmentDirectory"
      :needs-reason="checkInNeedsReason"
      :open="dialog === 'checkIn'"
      :pending="updateCheckInMutation.isPending.value"
      :errors="checkInErrors"
      :error-message="checkInsCommandErrorMessage"
      @close="closeDialog"
      @save="saveCheckIn"
    />
    <AdminUnsavedChangesDialog :guard="editor" />
    <v-snackbar v-model="successVisible" color="success" timeout="2600">
      {{ successMessage }}
    </v-snackbar>
  </div>
</template>

<style scoped>
/* The assignments come first; teams and roles are beside them on wide screens. */
.serving-page__layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-items: start;
  gap: var(--mbc-space-2xl) var(--mbc-space-xl);
}

@media (min-width: 1280px) {
  .serving-page__layout {
    grid-template-columns: minmax(0, 2fr) minmax(320px, 1fr);
  }
}

.serving-page__setup,
.serving-page__assignments {
  min-width: 0;
}
</style>
