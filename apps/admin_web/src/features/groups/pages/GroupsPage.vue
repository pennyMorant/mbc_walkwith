<script setup lang="ts">
import { ministryGroupStatusSchema } from "@mbc/api-contracts";

import AdminPageHeader from "@/core/ui/AdminPageHeader.vue";
import AdminUnsavedChangesDialog from "@/core/ui/AdminUnsavedChangesDialog.vue";

import GroupAddMemberDialog from "../components/GroupAddMemberDialog.vue";
import GroupCatalogCard from "../components/GroupCatalogCard.vue";
import GroupEditorDrawer from "../components/GroupEditorDrawer.vue";
import GroupWorkspaceCard from "../components/GroupWorkspaceCard.vue";
import { useGroupMinistryPage } from "../composables/use_group_ministry_page";
import { groupLabelItems, groupVisibilityItems } from "../group_presenters";

const {
  addMember,
  addMemberErrorMessage,
  addMemberOpen,
  addMemberPending,
  applicationPages,
  applications,
  applicationsCommandErrorMessage,
  applicationsErrorMessage,
  applicationsQuery,
  applicationsRefreshErrorMessage,
  attendance,
  attendanceCommandErrorMessage,
  attendanceErrorMessage,
  attendanceRefreshErrorMessage,
  canManage,
  canPickMember,
  groupErrors,
  groupFilterState,
  activityEditor,
  drawer,
  editor,
  editorCommandErrorMessage,
  editGroup,
  filters,
  filteredMemberships,
  form,
  groupPages,
  groups,
  groupsQuery,
  listErrorMessage,
  listRefreshErrorMessage,
  materialErrors,
  materialFilterState,
  materialFilters,
  materialForm,
  materialMutationPending,
  materialPages,
  materials,
  materialsCommandErrorMessage,
  materialsErrorMessage,
  materialsQuery,
  materialsRefreshErrorMessage,
  membershipFilterState,
  membershipFilters,
  membershipMutationPending,
  membershipsCommandErrorMessage,
  membershipsErrorMessage,
  membershipsQuery,
  membershipsRefreshErrorMessage,
  newGroup,
  openAddMember,
  reviewPending,
  reviewApplication,
  refreshGroups,
  savePending,
  saveGroup,
  selectedGroup,
  selectGroup,
  successMessage,
  successVisible,
  t,
  updateMaterialStatus,
  updateMembershipStatus,
  createMaterial
} = useGroupMinistryPage();
</script>

<template>
  <div>
    <AdminPageHeader
      :title="t('Groups')"
      :subtitle="t('Manage fellowship groups, applications, and member assignment.')"
    >
      <template #actions>
        <v-btn
          v-if="canManage"
          color="primary"
          prepend-icon="mdi-plus"
          @click="newGroup"
        >
          {{ t("New group") }}
        </v-btn>
      </template>
    </AdminPageHeader>

    <div class="groups-page__layout mt-4">
      <div class="groups-page__catalog">
        <GroupCatalogCard
          v-model:query="filters.query"
          v-model:status="filters.status"
          v-model:visibility="filters.visibility"
          :status-items="groupLabelItems(t, 'status', ministryGroupStatusSchema.options, t('common.all'))"
          :visibility-items="groupVisibilityItems(t, t('common.all'))"
          :filter-state="groupFilterState"
          :can-manage="canManage"
          :error-message="listErrorMessage"
          :refresh-error-message="listRefreshErrorMessage"
          :groups="groups"
          :pages="groupPages"
          :pending="groupsQuery.isPending.value"
          :selected-group-id="selectedGroup?.id ?? null"
          @edit="editGroup"
          @retry="refreshGroups"
          @select="selectGroup"
        />
      </div>

      <div class="groups-page__workspace">
        <GroupWorkspaceCard
          :membership-filter-state="membershipFilterState"
          :material-filter-state="materialFilterState"
          v-model:membership-status="membershipFilters.status"
          v-model:membership-query="membershipFilters.query"
          v-model:material-status="materialFilters.status"
          v-model:material-type="materialFilters.materialType"
          v-model:material-form="materialForm"
          :group="selectedGroup"
          :applications="applications"
          :application-pages="applicationPages"
          :memberships="filteredMemberships"
          :materials="materials"
          :material-pages="materialPages"
          :attendance-date="attendance.date.value"
          :attendance-members="attendance.members.value"
          :attendance-present="attendance.present.value"
          :meetings="attendance.meetings.value"
          :meeting-pages="attendance.meetingPages"
          :applications-pending="applicationsQuery.isPending.value"
          :applications-error-message="applicationsErrorMessage"
          :applications-refresh-error-message="applicationsRefreshErrorMessage"
          :applications-command-error-message="applicationsCommandErrorMessage"
          :memberships-pending="membershipsQuery.isPending.value"
          :memberships-error-message="membershipsErrorMessage"
          :memberships-refresh-error-message="membershipsRefreshErrorMessage"
          :memberships-command-error-message="membershipsCommandErrorMessage"
          :materials-pending="materialsQuery.isPending.value"
          :materials-error-message="materialsErrorMessage"
          :materials-refresh-error-message="materialsRefreshErrorMessage"
          :materials-command-error-message="materialsCommandErrorMessage"
          :attendance-pending="attendance.attendanceQuery.isPending.value"
          :attendance-error-message="attendanceErrorMessage"
          :attendance-refresh-error-message="attendanceRefreshErrorMessage"
          :attendance-command-error-message="attendanceCommandErrorMessage"
          :review-pending="reviewPending"
          :membership-mutation-pending="membershipMutationPending"
          :material-mutation-pending="materialMutationPending"
          :attendance-mutation-pending="attendance.savePending.value"
          :can-manage="canManage"
          :material-errors="materialErrors"
          @retry-applications="applicationsQuery.refetch()"
          @refresh-memberships="membershipsQuery.refetch()"
          @retry-materials="materialsQuery.refetch()"
          @retry-attendance="attendance.attendanceQuery.refetch()"
          @review="reviewApplication"
          @update-membership="updateMembershipStatus"
          @create-material="createMaterial"
          @update-material="updateMaterialStatus"
          @add-member="openAddMember"
          @open-attendance-date="attendance.openDate"
          @toggle-present="attendance.toggle"
          @toggle-everyone="attendance.toggleAll"
          @save-attendance="attendance.save"
        />
      </div>
    </div>

    <GroupEditorDrawer
      v-model="drawer"
      :selected-group="selectedGroup"
      :form="form"
      :can-manage="canManage"
      :errors="groupErrors"
      :save-loading="savePending"
      :command-error-message="editorCommandErrorMessage"
      @save="saveGroup"
    />
    <GroupAddMemberDialog
      v-model="addMemberOpen"
      :group-name="selectedGroup?.name ?? ''"
      :can-pick-member="canPickMember"
      :adding="addMemberPending"
      :error-message="addMemberErrorMessage"
      @add="addMember"
    />
    <AdminUnsavedChangesDialog :guard="editor" />
    <AdminUnsavedChangesDialog :guard="activityEditor" />

    <v-snackbar v-model="successVisible" color="success" timeout="2600">
      {{ successMessage }}
    </v-snackbar>
  </div>
</template>

<style scoped>
/* The catalog beside the workspace on wide screens, above it on narrow ones. */
.groups-page__layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-items: start;
  gap: var(--mbc-space-2xl) var(--mbc-space-xl);
}

@media (min-width: 1280px) {
  .groups-page__layout {
    grid-template-columns: minmax(320px, 1fr) minmax(0, 2fr);
  }
}

.groups-page__catalog,
.groups-page__workspace {
  min-width: 0;
}
</style>
