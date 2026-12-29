import type {
  GroupMaterialAssignment,
  GroupMaterialAssignmentCreateRequest,
  GroupMaterialType,
  GroupTaskStatus,
  MinistryGroup
} from "@mbc/api-contracts";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, type ComputedRef, type Ref } from "vue";

import {
  createGroupMaterial,
  listGroupMaterials,
  updateGroupMaterial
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
  groupMaterialFilterSnapshot,
  resetGroupMaterialForm,
  sameGroupIntent,
  todayDateInput,
  type GroupMaterialForm
} from "../group_workspace_models";
import { useGroupAttendance } from "./use_group_attendance";
import type { GroupMutationFeedback } from "./use_group_mutation_feedback";

type GroupActivityWorkspaceInput = {
  selectedGroup: Ref<MinistryGroup | null>;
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
  const materialFilters = reactive(createMaterialFilters());
  const materialFilterState = useAdminFilters({
    form: materialFilters,
    defaults: createMaterialFilters,
    snapshot: groupMaterialFilterSnapshot
  });
  const appliedMaterialFilters = materialFilterState.applied;
  const materialForm = reactive<GroupMaterialForm>({
    clientRequestId: crypto.randomUUID(),
    materialType: "manual",
    materialId: "",
    title: "",
    status: "assigned",
    dueAt: ""
  });
  const attendance = useGroupAttendance(input);
  const editor = useDrawerDirtyGuard({
    forms: { material: () => materialForm, attendance: () => attendance.changed.value }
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

  const invalidDate = () => input.t("A valid date and time is required.");
  const materialCheck = useFormCheck(() => ({
    title: materialForm.title.trim() ? null : input.t("form.required"),
    // Other material is only a title: there is nothing to choose.
    materialId:
      materialForm.materialType === "manual" || materialForm.materialId
        ? null
        : input.t("form.choose"),
    dueAt:
      optionalDateTimeInputToIso(materialForm.dueAt) === undefined
        ? invalidDate()
        : null
  }));
  const materialMutationPending = computed(
    () =>
      materialCreateMutation.isPending.value ||
      materialUpdateMutation.isPending.value
  );
  const materialsInitialError = computed(() =>
    materialsQuery.data.value === undefined ? materialsQuery.error.value : null
  );
  const materialsRefreshError = computed(() =>
    materialsQuery.data.value !== undefined ? materialsQuery.error.value : null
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

  function resetForGroupChange() {
    resetGroupMaterialForm(materialForm);
    attendance.openDate(todayDateInput());
    editor.markClean();
    materialCheck.reset();
  }

  return {
    materialFilterState,
    attendance: {
      ...attendance,
      openDate: (day: string) =>
        editor.requestLeave(() => attendance.openDate(day), ["attendance"])
    },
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
    resetForGroupChange,
    updateMaterialStatus
  };
}

type GroupMaterialCreateIntent = {
  groupId: string;
  payload: GroupMaterialAssignmentCreateRequest;
};

function materialCreatePayload(
  form: GroupMaterialForm
): GroupMaterialAssignmentCreateRequest | null {
  const dueAt = optionalDateTimeInputToIso(form.dueAt);
  if (dueAt === undefined) return null;
  return {
    clientRequestId: form.clientRequestId,
    materialType: form.materialType,
    materialId:
      form.materialType === "manual" ? "manual" : form.materialId,
    title: form.title.trim(),
    status: form.status,
    dueAt
  };
}

function dateTimeInputToIso(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function optionalDateTimeInputToIso(value: string) {
  return value ? dateTimeInputToIso(value) ?? undefined : null;
}
