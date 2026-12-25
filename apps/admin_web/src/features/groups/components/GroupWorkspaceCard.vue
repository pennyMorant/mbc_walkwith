<script setup lang="ts">
import type {
  GroupApplication,
  GroupApplicationStatus,
  GroupAttendanceRecord,
  GroupAttendanceStatus,
  GroupMaterialAssignment,
  GroupMaterialType,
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
import type {
  GroupAttendanceForm,
  GroupMaterialForm
} from "../group_workspace_models";
import GroupApplicationsPanel from "./GroupApplicationsPanel.vue";
import GroupAttendancePanel from "./GroupAttendancePanel.vue";
import GroupMaterialsPanel from "./GroupMaterialsPanel.vue";
import GroupMembershipsPanel from "./GroupMembershipsPanel.vue";

const applicationStatus = defineModel<GroupApplicationStatus | "">(
  "applicationStatus",
  { required: true }
);
const applicationQuery = defineModel<string>("applicationQuery", {
  required: true
});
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
const attendanceStatus = defineModel<GroupAttendanceStatus | "">(
  "attendanceStatus",
  { required: true }
);
const materialForm = defineModel<GroupMaterialForm>("materialForm", {
  required: true
});
const attendanceForm = defineModel<GroupAttendanceForm>("attendanceForm", {
  required: true
});

defineProps<{
  applicationFilterState: AdminFilterBarState;
  membershipFilterState: AdminFilterBarState;
  materialFilterState: AdminFilterBarState;
  attendanceFilterState: AdminFilterBarState;
  group: MinistryGroup | null;
  applications: GroupApplication[];
  applicationPages: ListPages;
  memberships: GroupMembership[];
  attendanceMemberships: GroupMembership[];
  materials: GroupMaterialAssignment[];
  materialPages: ListPages;
  attendance: GroupAttendanceRecord[];
  attendancePages: ListPages;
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
  attendanceErrors: FormErrors<"meetingDate" | "memberUserId">;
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
  recordAttendance: [];
}>();

const { t } = useI18n();
const tab = ref("applications");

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
      />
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
        <v-tab value="applications">{{ t("Applications") }}</v-tab>
        <v-tab value="memberships">{{ t("Members") }}</v-tab>
        <v-tab value="materials">{{ t("Materials") }}</v-tab>
        <v-tab value="attendance">{{ t("Attendance") }}</v-tab>
      </v-tabs>
      <v-divider />
      <v-window v-model="tab">
        <v-window-item value="applications">
          <GroupApplicationsPanel
            v-model:status="applicationStatus"
            v-model:query="applicationQuery"
            :applications="applications"
            :pages="applicationPages"
            :pending="applicationsPending"
            :error-message="applicationsErrorMessage"
            :refresh-error-message="applicationsRefreshErrorMessage"
            :command-error-message="applicationsCommandErrorMessage"
            :review-pending="reviewPending"
            :can-manage="canManage"
            :filter-state="applicationFilterState"
            @retry="emit('retryApplications')"
            @review="forwardReview"
          />
        </v-window-item>
        <v-window-item value="memberships">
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
            v-model:form="attendanceForm"
            v-model:status="attendanceStatus"
            :attendance="attendance"
            :pages="attendancePages"
            :memberships="attendanceMemberships"
            :pending="attendancePending"
            :error-message="attendanceErrorMessage"
            :refresh-error-message="attendanceRefreshErrorMessage"
            :command-error-message="attendanceCommandErrorMessage"
            :mutation-pending="attendanceMutationPending"
            :can-manage="canManage"
            :errors="attendanceErrors"
            :filter-state="attendanceFilterState"
            @retry="emit('retryAttendance')"
            @record="emit('recordAttendance')"
          />
        </v-window-item>
      </v-window>
    </template>
  </v-card>
</template>
