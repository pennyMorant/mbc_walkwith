<script setup lang="ts">
import type {
  ServingAssignment,
  ServingAssignmentStatus,
  ServingMemberOption,
  ServingRole,
  ServingTeam
} from "@mbc/api-contracts";
import { computed } from "vue";

import type { ServingAssignmentFilters } from "@/core/api/serving";
import { useI18n } from "@/core/i18n/i18n";
import type { ListPages } from "@/core/query/use_paged_list_query";
import AdminLoadMore from "@/core/ui/AdminLoadMore.vue";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";
import type { FormErrors } from "@/core/ui/use_form_check";
import ServingAssignmentResults from "./ServingAssignmentResults.vue";
import ServingFeedbackAlerts from "./ServingFeedbackAlerts.vue";
import { servingMemberLabel } from "../serving_presenters";
import type { ServingAssignmentForm } from "../serving_workspace_models";
import { servingLabelItems } from "../serving_presenters";

const form = defineModel<ServingAssignmentForm>("form", { required: true });
const filters = defineModel<ServingAssignmentFilters>("filters", {
  required: true
});
const props = defineProps<{
  filterState: AdminFilterBarState;
  assignments: ServingAssignment[];
  pages: ListPages;
  members: ServingMemberOption[];
  teams: ServingTeam[];
  roles: ServingRole[];
  errorMessage: string;
  refreshErrorMessage: string;
  commandErrorMessage: string;
  loading: boolean;
  canManage: boolean;
  errors: FormErrors<
    "teamId" | "roleId" | "userId" | "title" | "startsAt" | "endsAt"
  >;
  createPending: boolean;
  updatePending: boolean;
}>();
const emit = defineEmits<{
  create: [];
  retry: [];
  updateStatus: [
    assignment: ServingAssignment,
    status: ServingAssignmentStatus
  ];
}>();
const { t } = useI18n();

const teamItems = computed(() =>
  props.teams.map((team) => ({ title: team.name, value: team.id }))
);
const roleItems = computed(() =>
  props.roles
    .filter((role) => !form.value.teamId || role.teamId === form.value.teamId)
    .map((role) => ({ title: role.name, value: role.id }))
);
const memberItems = computed(() =>
  props.members.map((member) => ({
    title: servingMemberLabel(member),
    value: member.id
  }))
);
</script>

<template>
  <v-card>
    <div class="px-4 pt-5 pb-3">
      <AdminPanelHeader :title="t('Assignments')" />
    </div>
    <ServingFeedbackAlerts
      :refresh-error-message="refreshErrorMessage"
      :command-error-message="commandErrorMessage"
      inset
      @retry="emit('retry')"
    />
    <AdminDataState
      :pending="loading"
      :error-message="errorMessage"
      :empty="false"
      empty-title=""
      :retry-label="t('common.refresh')"
      @retry="emit('retry')"
    >
      <div v-if="canManage" class="serving-inline-form mx-4 mt-1 mb-4">
        <v-row dense>
          <v-col cols="12" md="6">
            <v-select
              v-model="form.teamId"
              :disabled="createPending"
              :items="teamItems"
              :label="t('Team')"
              :error-messages="errors.teamId"
              variant="outlined"
              hide-details="auto"
              density="compact"
            />
          </v-col>
          <v-col cols="12" md="6">
            <v-select
              v-model="form.roleId"
              :disabled="createPending"
              :items="roleItems"
              :label="t('Role')"
              :error-messages="errors.roleId"
              variant="outlined"
              hide-details="auto"
              density="compact"
            />
          </v-col>
          <v-col cols="12">
            <v-select
              v-model="form.userId"
              :disabled="createPending"
              :items="memberItems"
              :label="t('Member')"
              :error-messages="errors.userId"
              variant="outlined"
              hide-details="auto"
              density="compact"
            />
          </v-col>
          <v-col cols="12" md="6">
            <v-text-field
              v-model="form.title"
              :disabled="createPending"
              :label="t('Assignment title')"
              :error-messages="errors.title"
              variant="outlined"
              hide-details="auto"
              density="compact"
            />
          </v-col>
          <v-col cols="12" md="6">
            <v-text-field
              v-model="form.location"
              :disabled="createPending"
              :label="t('Location')"
              variant="outlined"
              hide-details="auto"
              density="compact"
            />
          </v-col>
          <v-col cols="12" md="6">
            <v-text-field
              v-model="form.startsAt"
              :disabled="createPending"
              :label="t('Starts at')"
              :error-messages="errors.startsAt"
              type="datetime-local"
              variant="outlined"
              hide-details="auto"
              density="compact"
            />
          </v-col>
          <v-col cols="12" md="6">
            <v-text-field
              v-model="form.endsAt"
              :disabled="createPending"
              :label="t('Ends at')"
              :error-messages="errors.endsAt"
              type="datetime-local"
              variant="outlined"
              hide-details="auto"
              density="compact"
            />
          </v-col>
          <v-col cols="12">
            <v-textarea
              v-model="form.note"
              :disabled="createPending"
              :label="t('Note')"
              rows="2"
              variant="outlined"
              hide-details="auto"
              density="compact"
            />
          </v-col>
        </v-row>
        <div class="d-flex justify-end mt-3">
          <v-btn
            color="primary"
            prepend-icon="mdi-calendar-plus"
            :disabled="createPending"
            :loading="createPending"
            @click="emit('create')"
          >
            {{ t("Create assignment") }}
          </v-btn>
        </div>
      </div>

      <v-divider />
      <AdminFilterBar class="pa-4" :state="filterState">
        <template #search>
          <v-text-field
            v-model="filters.query"
            :placeholder="t('Search')"
            :aria-label="t('Search')"
            prepend-inner-icon="mdi-magnify"
            density="compact"
            variant="outlined"
            hide-details
          />
        </template>
        <AdminFilterSelect
          v-model="filters.status"
          :items="
            servingLabelItems(
              t,
              'assignmentStatus',
              ['scheduled', 'confirmed', 'declined', 'swap_requested', 'covered', 'cancelled'],
              t('common.all')
            )
          "
          :label="t('Status')"
        />
      </AdminFilterBar>
      <v-divider />
      <ServingAssignmentResults
        :assignments="assignments"
        :loading="loading"
        :can-manage="canManage"
        :update-pending="updatePending"
        @update-status="(assignment, status) => emit('updateStatus', assignment, status)"
      />
      <AdminLoadMore :pages="pages" />
    </AdminDataState>
  </v-card>
</template>

<style scoped>
/* The new-assignment form is an inset group above the list. */
.serving-inline-form {
  padding: var(--mbc-space-lg);
  border-radius: var(--mbc-radius-md);
  background: var(--mbc-surface-subtle);
}
</style>
