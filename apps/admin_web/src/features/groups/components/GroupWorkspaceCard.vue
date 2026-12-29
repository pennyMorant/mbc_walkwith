<script setup lang="ts">
import type {
  GroupApplication,
  GroupAttendance,
  GroupMaterialAssignment,
  GroupMaterialType,
  GroupMeeting,
  GroupMembership,
  GroupMembershipStatus,
  GroupTaskStatus,
  MinistryGroup
} from "@mbc/api-contracts";
import { ref } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import type { ListPages } from "@/core/query/use_paged_list_query";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";
import type { FormErrors } from "@/core/ui/use_form_check";
import type { GroupMaterialForm } from "../group_workspace_models";
import GroupApplicationsPanel from "./GroupApplicationsPanel.vue";
import GroupAttendancePanel from "./GroupAttendancePanel.vue";
import GroupMaterialsPanel from "./GroupMaterialsPanel.vue";
import GroupMembershipsPanel from "./GroupMembershipsPanel.vue";

const membershipStatus = defineModel<GroupMembershipStatus | "">(
  "membershipStatus",
  { required: true }
);
const membershipQuery = defineModel<string>("membershipQuery", {
  required: true
});
const materialStatus = defineModel<GroupTaskStatus | "">("materialStatus", {
  required: true
});
const materialType = defineModel<GroupMaterialType | "">("materialType", {
  required: true
});
const materialForm = defineModel<GroupMaterialForm>("materialForm", {
  required: true
});

defineProps<{
  membershipFilterState: AdminFilterBarState;
  materialFilterState: AdminFilterBarState;
  group: MinistryGroup | null;
  applications: GroupApplication[];
  applicationPages: ListPages;
  memberships: GroupMembership[];
  materials: GroupMaterialAssignment[];
  materialPages: ListPages;
  attendanceDate: string;
  attendanceMembers: GroupAttendance["members"];
  attendancePresent: string[];
  meetings: GroupMeeting[];
  meetingPages: ListPages;
  applicationsPending: boolean;
  applicationsErrorMessage: string;
  applicationsRefreshErrorMessage: string;
  applicationsCommandErrorMessage: string;
  membershipsPending: boolean;
  membershipsErrorMessage: string;
  membershipsRefreshErrorMessage: string;
  membershipsCommandErrorMessage: string;
  materialsPending: boolean;
  materialsErrorMessage: string;
  materialsRefreshErrorMessage: string;
  materialsCommandErrorMessage: string;
  attendancePending: boolean;
  attendanceErrorMessage: string;
  attendanceRefreshErrorMessage: string;
  attendanceCommandErrorMessage: string;
  reviewPending: boolean;
  membershipMutationPending: boolean;
  materialMutationPending: boolean;
  attendanceMutationPending: boolean;
  canManage: boolean;
  materialErrors: FormErrors<"title" | "materialId" | "dueAt">;
}>();

const emit = defineEmits<{
  retryApplications: [];
  refreshMemberships: [];
  retryMaterials: [];
  retryAttendance: [];
  review: [applicationId: string, status: "approved" | "declined"];
  updateMembership: [membership: GroupMembership, status: GroupMembershipStatus];
  createMaterial: [];
  updateMaterial: [material: GroupMaterialAssignment, status: GroupTaskStatus];
  addMember: [];
  openAttendanceDate: [date: string];
  togglePresent: [userId: string];
  toggleEveryone: [];
  saveAttendance: [];
}>();

const { t } = useI18n();
const tab = ref("memberships");

function forwardReview(
  applicationId: string,
  status: "approved" | "declined"
) {
  emit("review", applicationId, status);
}

function forwardMembershipUpdate(
  membership: GroupMembership,
  status: GroupMembershipStatus
) {
  emit("updateMembership", membership, status);
}

function forwardMaterialUpdate(
  material: GroupMaterialAssignment,
  status: GroupTaskStatus
) {
  emit("updateMaterial", material, status);
}
</script>

<template>
  <v-card>
    <div class="px-4 pt-5 pb-3">
      <AdminPanelHeader
        :title="group?.name || t('Group workspace')"
        :subtitle="
          group
            ? `${group.meetingTime || t('common.notSet')} · ${group.location || t('common.notSet')}`
            : ''
        "
      >
        <template v-if="group && canManage" #actions>
          <v-btn variant="outlined" @click="emit('addMember')">
            {{ t("groups.addMember") }}
          </v-btn>
        </template>
      </AdminPanelHeader>
    </div>
    <AdminDataState
      v-if="!group"
      :pending="false"
      error-message=""
      :empty="true"
      :empty-title="t('Select a group to manage its ministry workflow.')"
      empty-icon="mdi-account-group-outline"
    />
    <template v-else>
      <v-tabs v-model="tab" class="px-1" color="primary" show-arrows>
        <v-tab value="memberships">{{ t("Members") }}</v-tab>
        <v-tab value="attendance">{{ t("Attendance") }}</v-tab>
        <v-tab value="materials">{{ t("Materials") }}</v-tab>
      </v-tabs>
      <v-divider />
      <v-window v-model="tab">
        <v-window-item value="memberships">
          <GroupApplicationsPanel
            :applications="applications"
            :pages="applicationPages"
            :pending="applicationsPending"
            :error-message="applicationsErrorMessage"
            :refresh-error-message="applicationsRefreshErrorMessage"
            :command-error-message="applicationsCommandErrorMessage"
            :review-pending="reviewPending"
            :can-manage="canManage"
            @retry="emit('retryApplications')"
            @review="forwardReview"
          />
          <GroupMembershipsPanel
            v-model:status="membershipStatus"
            v-model:query="membershipQuery"
            :filter-state="membershipFilterState"
            :memberships="memberships"
            :pending="membershipsPending"
            :error-message="membershipsErrorMessage"
            :refresh-error-message="membershipsRefreshErrorMessage"
            :command-error-message="membershipsCommandErrorMessage"
            :update-pending="membershipMutationPending"
            :can-manage="canManage"
            @retry="emit('refreshMemberships')"
            @update-status="forwardMembershipUpdate"
          />
        </v-window-item>
        <v-window-item value="materials">
          <GroupMaterialsPanel
            v-model:form="materialForm"
            v-model:status="materialStatus"
            v-model:material-type="materialType"
            :materials="materials"
            :pages="materialPages"
            :pending="materialsPending"
            :error-message="materialsErrorMessage"
            :refresh-error-message="materialsRefreshErrorMessage"
            :command-error-message="materialsCommandErrorMessage"
            :mutation-pending="materialMutationPending"
            :can-manage="canManage"
            :errors="materialErrors"
            :filter-state="materialFilterState"
            @retry="emit('retryMaterials')"
            @create="emit('createMaterial')"
            @update-status="forwardMaterialUpdate"
          />
        </v-window-item>
        <v-window-item value="attendance">
          <GroupAttendancePanel
            :date="attendanceDate"
            :members="attendanceMembers"
            :present="attendancePresent"
            :meetings="meetings"
            :meeting-pages="meetingPages"
            :pending="attendancePending"
            :error-message="attendanceErrorMessage"
            :refresh-error-message="attendanceRefreshErrorMessage"
            :command-error-message="attendanceCommandErrorMessage"
            :saving="attendanceMutationPending"
            :can-manage="canManage"
            @retry="emit('retryAttendance')"
            @open-date="emit('openAttendanceDate', $event)"
            @toggle="emit('togglePresent', $event)"
            @toggle-all="emit('toggleEveryone')"
            @save="emit('saveAttendance')"
          />
        </v-window-item>
      </v-window>
    </template>
  </v-card>
</template>
