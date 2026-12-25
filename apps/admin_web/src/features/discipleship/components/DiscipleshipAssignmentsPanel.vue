<script setup lang="ts">
import type {
  DiscipleshipAssignment,
  DiscipleshipAssignmentCreateRequest,
  DiscipleshipStage,
  DiscipleshipTask,
  DiscipleshipTaskStatus
} from "@mbc/api-contracts";
import { computed, ref, watch } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import {
  usePersonNames,
  type AdminNameOption
} from "@/core/query/use_admin_name_options";
import type { ListPages } from "@/core/query/use_paged_list_query";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
import AdminMemberPicker from "@/core/ui/AdminMemberPicker.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";
import type { FormErrors } from "@/core/ui/use_form_check";
import type { DiscipleshipAssignmentFilterForm } from "../discipleship_workspace_models";
import DiscipleshipAssignmentResults from "./DiscipleshipAssignmentResults.vue";
import DiscipleshipProgressDrawer from "./DiscipleshipProgressDrawer.vue";
import DiscipleshipRecoveryAlerts from "./DiscipleshipRecoveryAlerts.vue";

const props = defineProps<{
  assignmentFilters: DiscipleshipAssignmentFilterForm;
  filterState: AdminFilterBarState;
  assignmentForm: DiscipleshipAssignmentCreateRequest;
  assignments: DiscipleshipAssignment[];
  pages: ListPages;
  assignmentSourceTypeItems: unknown[];
  assignmentStatusItems: unknown[];
  canManage: boolean;
  /** `users:read`: members are picked by name; without it they cannot be picked. */
  canPickMember: boolean;
  /** `newcomers:read`: newcomers are picked by name. */
  canPickNewcomer: boolean;
  /** Admin accounts to assign; null when they cannot be read. */
  assigneeOptions: AdminNameOption[] | null;
  commandErrorMessage: string;
  errorMessage: string;
  errors: FormErrors<"userId" | "sourceId">;
  hasSelectedJourney: boolean;
  /** Only an active journey takes new assignments. */
  journeyActive: boolean;
  pending: boolean;
  progressErrorMessage: string;
  progressErrorAssignmentId: string;
  progressSaving: boolean;
  refreshErrorMessage: string;
  saving: boolean;
  stages: DiscipleshipStage[];
  taskStatusItems: unknown[];
  tasks: DiscipleshipTask[];
}>();

defineEmits<{
  assign: [];
  retry: [];
  updateProgress: [
    input: {
      assignmentId: string;
      taskId: string;
      status: DiscipleshipTaskStatus;
      note: string;
    }
  ];
}>();

const { t } = useI18n();
const progressDrawer = ref(false);
const selectedAssignmentId = ref<string | null>(null);
/** Tells the page whose progress is on screen, "" for none. */
const openProgressId = defineModel<string>("openProgressId", { required: true });
watch([progressDrawer, selectedAssignmentId], ([open, id]) => {
  openProgressId.value = open && id ? id : "";
});

const selectedAssignment = computed(
  () =>
    props.assignments.find(
      (assignment) => assignment.id === selectedAssignmentId.value
    ) ?? null
);

watch(selectedAssignment, (assignment) => {
  if (!assignment) progressDrawer.value = false;
});

// Assignments name their member, and a newcomer source, only by id.
const memberNames = usePersonNames(
  "members",
  () => props.canPickMember,
  () => props.assignments.map((assignment) => assignment.userId)
);
const newcomerNames = usePersonNames(
  "newcomers",
  () => props.canPickNewcomer,
  () =>
    props.assignments
      .filter((assignment) => assignment.sourceType === "newcomer")
      .map((assignment) => assignment.sourceId ?? "")
);

const taskTitles = computed(
  () => new Map(props.tasks.map((task) => [task.id, task.title]))
);

// The form holds nullable ids; the pickers hold "" for none.
// Without access to pick the person, Assign stays off; the picker's note says why.
const pickersAvailable = computed(() => props.canPickMember &&
  (props.assignmentForm.sourceType !== "newcomer" || props.canPickNewcomer));

const newcomerId = computed({
  get: () => props.assignmentForm.sourceId ?? "",
  set: (value: string) => {
    props.assignmentForm.sourceId = value || null;
  }
});
const assigneeAccountId = computed({
  get: () => props.assignmentForm.assigneeAdminUserId ?? null,
  set: (value: string | null) => {
    props.assignmentForm.assigneeAdminUserId = value || null;
  }
});

function openProgress(assignment: DiscipleshipAssignment) {
  selectedAssignmentId.value = assignment.id;
  progressDrawer.value = true;
}

</script>

<template>
  <div>
    <AdminFilterBar :state="filterState">
      <template #heading>
        <h3 class="section-heading ma-0">{{ t("Journey assignments") }}</h3>
        <p class="text-caption text-medium-emphasis ma-0">
          {{ t("Assignments connect a member or newcomer to the selected journey.") }}
        </p>
      </template>
      <AdminFilterSelect
        v-model="assignmentFilters.status"
        :items="assignmentStatusItems"
        :label="t('Status')"
      />
      <AdminMemberPicker
        v-model="assignmentFilters.userId"
        filter
        :enabled="canPickMember"
        :label="t('discipleship.memberFilter')"
        :all-title="t('filters.allMembers')"
        hide-details
      />
    </AdminFilterBar>

    <DiscipleshipRecoveryAlerts
      class="mt-4"
      :error-message="commandErrorMessage"
      :refresh-error-message="refreshErrorMessage"
      @retry="$emit('retry')"
    />

    <v-alert
      v-if="errorMessage"
      class="mt-4"
      type="error"
      variant="tonal"
    >
      <div class="d-flex align-center justify-space-between ga-3">
        <span>{{ errorMessage }}</span>
        <v-btn size="small" variant="text" @click="$emit('retry')">
          {{ t("common.refresh") }}
        </v-btn>
      </div>
    </v-alert>

    <v-progress-linear
      v-else-if="pending"
      class="mt-4"
      color="primary"
      indeterminate
    />

    <DiscipleshipAssignmentResults
      v-else
      :assignments="assignments"
      :pages="pages"
      :has-tasks="tasks.length > 0"
      :task-titles="taskTitles"
      :member-names="memberNames"
      :newcomer-names="newcomerNames"
      @manage-progress="openProgress"
    />

    <div class="journey-assign-form mt-6">
      <v-row dense>
        <v-col cols="12" md="3">
          <v-select
            v-model="assignmentForm.sourceType"
            :disabled="!canManage || !hasSelectedJourney || saving"
            :items="assignmentSourceTypeItems"
            :label="t('Source type')"
            density="compact"
            variant="outlined"
            hide-details="auto"
          />
        </v-col>
        <v-col v-if="assignmentForm.sourceType === 'newcomer'" cols="12" md="4">
          <AdminMemberPicker
            v-model="newcomerId"
            source="newcomers"
            :enabled="canPickNewcomer"
            :disabled="!canManage || !hasSelectedJourney || saving"
            :label="t('discipleship.assignNewcomer')"
            :error-messages="errors.sourceId"
            explain-when-hidden
          />
        </v-col>
        <v-col cols="12" :md="assignmentForm.sourceType === 'newcomer' ? 5 : 9">
          <AdminMemberPicker
            v-model="assignmentForm.userId"
            :enabled="canPickMember"
            :disabled="!canManage || !hasSelectedJourney || saving"
            :label="
              t(
                assignmentForm.sourceType === 'newcomer'
                  ? 'discipleship.newcomerAccount'
                  : 'discipleship.assignMember'
              )
            "
            :error-messages="errors.userId"
            explain-when-hidden
          />
        </v-col>
        <v-col cols="12" md="4">
          <v-text-field
            v-model="assignmentForm.assigneeName"
            :disabled="!canManage || !hasSelectedJourney || saving"
            :label="t('Assignee')"
            density="compact"
            variant="outlined"
            hide-details="auto"
          />
        </v-col>
        <v-col v-if="assigneeOptions" cols="12" md="5">
          <v-autocomplete
            v-model="assigneeAccountId"
            :disabled="!canManage || !hasSelectedJourney || saving"
            :items="assigneeOptions"
            :label="t('discipleship.assigneeAccount')"
            :no-data-text="t('filters.noMatches')"
            clearable
            density="compact"
            variant="outlined"
            hide-details="auto"
          />
        </v-col>
        <v-col cols="12" md="3">
          <v-btn
            v-if="canManage"
            block
            color="primary"
            :disabled="!journeyActive || !pickersAvailable || saving"
            :loading="saving"
            @click="$emit('assign')"
          >
            {{ t("Assign") }}
          </v-btn>
        </v-col>
      </v-row>
    </div>

    <DiscipleshipProgressDrawer
      v-model="progressDrawer"
      :assignment="selectedAssignment"
      :can-manage="canManage"
      :error-message="
        selectedAssignmentId === progressErrorAssignmentId
          ? progressErrorMessage
          : ''
      "
      :saving="progressSaving"
      :stages="stages"
      :status-items="taskStatusItems"
      :tasks="tasks"
      @save="$emit('updateProgress', $event)"
    />
  </div>
</template>

<style scoped>
/* The new-assignment form is an inset group under the list. */
.journey-assign-form {
  padding: var(--mbc-space-lg);
  border-radius: var(--mbc-radius-md);
  background: var(--mbc-surface-subtle);
}
</style>
