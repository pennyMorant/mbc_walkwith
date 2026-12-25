import type {
  GroupAttendanceStatus,
  GroupAttendanceUpsertRequest,
  GroupMaterialAssignment,
  GroupMaterialAssignmentCreateRequest,
  GroupMaterialType,
  GroupMembership,
  GroupTaskStatus,
  MinistryGroup
} from "@mbc/api-contracts";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, type ComputedRef, type Ref } from "vue";

import {
  createGroupMaterial,
  listGroupAttendance,
  listGroupMaterials,
  updateGroupMaterial,
  upsertGroupAttendance
} from "@/core/api/group_activity";
import {
  renewRefusedSubmission,
  renewUsedSubmission
} from "@/core/api/submission_id";
import { usePagedListQuery } from "@/core/query/use_paged_list_query";
import { useAdminFilters } from "@/core/ui/use_admin_filters";
import { useDrawerDirtyGuard } from "@/core/ui/use_drawer_dirty_guard";
import { useFormCheck } from "@/core/ui/use_form_check";
import {
  currentGroupDateTimeInput,
  groupAttendanceFilterSnapshot,
  groupMaterialFilterSnapshot,
  resetGroupActivityForms,
  sameGroupIntent,
  type GroupAttendanceForm,
  type GroupMaterialForm
} from "../group_workspace_models";
import type { GroupMutationFeedback } from "./use_group_mutation_feedback";

type GroupActivityWorkspaceInput = {
  selectedGroup: Ref<MinistryGroup | null>;
  memberships: ComputedRef<GroupMembership[]>;
  canManage: ComputedRef<boolean>;
  feedback: GroupMutationFeedback;
  t: (key: string) => string;
};

export function useGroupActivityWorkspace(input: GroupActivityWorkspaceInput) {
  const queryClient = useQueryClient();
  const createMaterialFilters = () => ({
    status: "" as GroupTaskStatus | "",
    materialType: "" as GroupMaterialType | ""
  });
  const createAttendanceFilters = () => ({
    status: "" as GroupAttendanceStatus | ""
  });
  const materialFilters = reactive(createMaterialFilters());
  const attendanceFilters = reactive(createAttendanceFilters());
  const materialFilterState = useAdminFilters({
    form: materialFilters,
    defaults: createMaterialFilters,
    snapshot: groupMaterialFilterSnapshot
  });
  const attendanceFilterState = useAdminFilters({
    form: attendanceFilters,
    defaults: createAttendanceFilters,
    snapshot: groupAttendanceFilterSnapshot
  });
  const appliedMaterialFilters = materialFilterState.applied;
  const appliedAttendanceFilters = attendanceFilterState.applied;
  const materialForm = reactive<GroupMaterialForm>({
    clientRequestId: crypto.randomUUID(),
    materialType: "manual",
    materialId: "",
    title: "",
    status: "assigned",
    dueAt: ""
  });
  const attendanceForm = reactive<GroupAttendanceForm>({
    meetingDate: currentGroupDateTimeInput(),
    memberUserId: "",
    status: "present",
    note: ""
  });
  const editor = useDrawerDirtyGuard({
    forms: { material: () => materialForm, attendance: () => attendanceForm }
  });
  const selectedGroupId = computed(() => input.selectedGroup.value?.id ?? null);

  const {
    query: materialsQuery,
    rows: materials,
    pages: materialPages
  } = usePagedListQuery({
    queryKey: () =>
      [
        "group-materials",
        selectedGroupId.value,
        { ...appliedMaterialFilters.value, limit: 100 }
      ] as const,
    enabled: () => Boolean(selectedGroupId.value),
    readPage: ([, groupId, query], cursor) =>
      listGroupMaterials(groupId!, { ...query, cursor })
  });
  const {
    query: attendanceQuery,
    rows: attendance,
    pages: attendancePages
  } = usePagedListQuery({
    queryKey: () =>
      [
        "group-attendance",
        selectedGroupId.value,
        { ...appliedAttendanceFilters.value, limit: 100 }
      ] as const,
    enabled: () => Boolean(selectedGroupId.value),
    readPage: ([, groupId, query], cursor) =>
      listGroupAttendance(groupId!, { ...query, cursor })
  });

  function assertManage() {
    if (!input.canManage.value) {
      throw new Error(input.t("Group manage access required"));
    }
  }

  const materialCreateMutation = useMutation({
    onMutate: (intent: GroupMaterialCreateIntent) =>
      input.feedback.begin("material-command", intent.groupId),
    mutationFn: (intent: GroupMaterialCreateIntent) => {
      assertManage();
      return createGroupMaterial(intent.groupId, intent.payload);
    },
    onSuccess: async (_material, intent, context) => {
      const currentPayload = materialCreatePayload(materialForm);
      if (
        input.feedback.isCurrent(context) &&
        currentPayload &&
        sameGroupIntent(currentPayload, intent.payload)
      ) {
        materialForm.materialId = "";
        materialForm.title = "";
        materialForm.dueAt = "";
        editor.markClean("material");
        materialCheck.reset();
      }
      // The next material, whether the form was emptied or edited meanwhile.
      renewUsedSubmission(materialForm, intent.payload.clientRequestId);
      input.feedback.succeed(context, input.t("Material assigned."));
      await queryClient.invalidateQueries({ queryKey: ["group-materials"] });
    },
    // The form keeps its submission id, so assigning again cannot add a second
    // material. When that id already created another one, the list reloads and
    // the form keeps what was typed under a new id.
    onError: (error, intent, context) => {
      const sentId = intent.payload.clientRequestId;
      if (renewRefusedSubmission(materialForm, sentId, error)) {
        void queryClient.invalidateQueries({ queryKey: ["group-materials"] });
      }
      input.feedback.capture(error, intent, context);
    }
  });
  const materialUpdateMutation = useMutation({
    onMutate: (intent: {
      groupId: string;
      materialId: string;
      status: GroupTaskStatus;
    }) => input.feedback.begin("material-command", intent.groupId),
    mutationFn: (intent: {
      groupId: string;
      materialId: string;
      status: GroupTaskStatus;
    }) => {
      assertManage();
      return updateGroupMaterial(intent.groupId, intent.materialId, {
        status: intent.status
      });
    },
    onSuccess: async (_material, _variables, context) => {
      input.feedback.succeed(context, input.t("Material updated."));
      await queryClient.invalidateQueries({ queryKey: ["group-materials"] });
    },
    onError: (error, variables, context) =>
      input.feedback.capture(error, variables, context)
  });
  const attendanceMutation = useMutation({
    onMutate: (intent: GroupAttendanceIntent) =>
      input.feedback.begin("attendance-save", intent.groupId),
    mutationFn: (intent: GroupAttendanceIntent) => {
      assertManage();
      return upsertGroupAttendance(intent.groupId, intent.payload);
    },
    onSuccess: async (_record, intent, context) => {
      const currentPayload = attendancePayload(attendanceForm);
      if (
        input.feedback.isCurrent(context) &&
        currentPayload &&
        sameGroupIntent(currentPayload, intent.payload)
      ) {
        attendanceForm.note = "";
        editor.markClean("attendance");
        attendanceCheck.reset();
      }
      input.feedback.succeed(context, input.t("Attendance saved."));
      await queryClient.invalidateQueries({ queryKey: ["group-attendance"] });
    },
    onError: (error, variables, context) =>
      input.feedback.capture(error, variables, context)
  });

  const invalidDate = () => input.t("A valid date and time is required.");
  const materialCheck = useFormCheck(() => ({
    title: materialForm.title.trim() ? null : input.t("form.required"),
    materialId: materialForm.materialId.trim() ? null : input.t("form.required"),
    dueAt:
      optionalDateTimeInputToIso(materialForm.dueAt) === undefined
        ? invalidDate()
        : null
  }));
  const attendanceCheck = useFormCheck(() => ({
    meetingDate: !attendanceForm.meetingDate
      ? input.t("form.choose")
      : dateTimeInputToIso(attendanceForm.meetingDate)
        ? null
        : invalidDate(),
    memberUserId: input.memberships.value.some(
      (membership) =>
        membership.userId === attendanceForm.memberUserId &&
        membership.status !== "inactive"
    )
      ? null
      : input.t("form.choose")
  }));
  const materialMutationPending = computed(
    () =>
      materialCreateMutation.isPending.value ||
      materialUpdateMutation.isPending.value
  );
  const attendanceMutationPending = computed(
    () => attendanceMutation.isPending.value
  );
  const materialsInitialError = computed(() =>
    materialsQuery.data.value === undefined ? materialsQuery.error.value : null
  );
  const materialsRefreshError = computed(() =>
    materialsQuery.data.value !== undefined ? materialsQuery.error.value : null
  );
  const attendanceInitialError = computed(() =>
    attendanceQuery.data.value === undefined ? attendanceQuery.error.value : null
  );
  const attendanceRefreshError = computed(() =>
    attendanceQuery.data.value !== undefined ? attendanceQuery.error.value : null
  );

  function createMaterial() {
    const groupId = input.selectedGroup.value?.id;
    if (
      !input.canManage.value ||
      !groupId ||
      materialMutationPending.value ||
      !materialCheck.check()
    ) {
      return;
    }
    const payload = materialCreatePayload(materialForm);
    if (payload) materialCreateMutation.mutate({ groupId, payload });
  }

  function updateMaterialStatus(
    material: GroupMaterialAssignment,
    status: GroupTaskStatus
  ) {
    const groupId = input.selectedGroup.value?.id;
    if (
      !groupId ||
      !input.canManage.value ||
      materialMutationPending.value
    ) {
      return;
    }
    materialUpdateMutation.mutate({ groupId, materialId: material.id, status });
  }

  function recordAttendance() {
    const groupId = input.selectedGroup.value?.id;
    if (
      !input.canManage.value ||
      !groupId ||
      attendanceMutation.isPending.value ||
      !attendanceCheck.check()
    ) {
      return;
    }
    const payload = attendancePayload(attendanceForm);
    if (payload) attendanceMutation.mutate({ groupId, payload });
  }

  function resetForGroupChange() {
    resetGroupActivityForms(materialForm, attendanceForm);
    editor.markClean();
    materialCheck.reset();
    attendanceCheck.reset();
  }

  return {
    attendanceFilterState,
    materialFilterState,
    attendance,
    attendanceErrors: attendanceCheck.errors,
    attendanceFilters,
    attendanceForm,
    attendanceMutationPending,
    attendanceInitialError,
    attendancePages,
    attendanceQuery,
    attendanceRefreshError,
    createMaterial,
    editor,
    materialErrors: materialCheck.errors,
    materialFilters,
    materialForm,
    materialMutationPending,
    materialPages,
    materials,
    materialsInitialError,
    materialsQuery,
    materialsRefreshError,
    recordAttendance,
    resetForGroupChange,
    updateMaterialStatus
  };
}

type GroupMaterialCreateIntent = {
  groupId: string;
  payload: GroupMaterialAssignmentCreateRequest;
};

type GroupAttendanceIntent = {
  groupId: string;
  payload: GroupAttendanceUpsertRequest;
};

function materialCreatePayload(
  form: GroupMaterialForm
): GroupMaterialAssignmentCreateRequest | null {
  const dueAt = optionalDateTimeInputToIso(form.dueAt);
  if (dueAt === undefined) return null;
  return {
    clientRequestId: form.clientRequestId,
    materialType: form.materialType,
    materialId: form.materialId.trim(),
    title: form.title.trim(),
    status: form.status,
    dueAt
  };
}

function attendancePayload(
  form: GroupAttendanceForm
): GroupAttendanceUpsertRequest | null {
  const meetingDate = dateTimeInputToIso(form.meetingDate);
  if (!meetingDate) return null;
  return {
    meetingDate,
    memberUserId: form.memberUserId,
    status: form.status,
    note: form.note.trim()
  };
}

function dateTimeInputToIso(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function optionalDateTimeInputToIso(value: string) {
  return value ? dateTimeInputToIso(value) ?? undefined : null;
}
