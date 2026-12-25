import type {
  ReadingPlan,
  ReadingPlanAssignmentCreateRequest,
  ReadingPlanCreateRequest,
  ReadingPlanDayUpsertRequest,
  ReadingPlanUpdateRequest
} from "@mbc/api-contracts";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref, watch } from "vue";

import { formatApiErrorMessage, isApiRequestError } from "@/core/api/api_errors";
import {
  createReadingPlan,
  createReadingPlanAssignment,
  readingPlanAssignmentSourceTypeOptions,
  readingPlanAssignmentStatusOptions,
  readingPlanStatusOptions,
  readingPlanUserTypeOptions,
  readingPlanVisibilityOptions,
  updateReadingPlan,
  upsertReadingPlanDay
} from "@/core/api/reading_plans";
import { renewRefusedSubmission } from "@/core/api/submission_id";
import { useAdminAuthStore } from "@/core/auth/auth_store";
import { useI18n } from "@/core/i18n/i18n";
import { useAdminToast } from "@/core/ui/use_admin_toast";
import { useCommandFailure } from "@/core/ui/use_command_failure";
import { useDrawerDirtyGuard } from "@/core/ui/use_drawer_dirty_guard";
import { useFormCheck } from "@/core/ui/use_form_check";

import {
  readingPlanAssignmentPayload,
  readingPlanCreatePayload,
  readingPlanDayPayload,
  readingPlanUpdatePayload
} from "../reading_plan_form_payloads";
import { readingPlanLabelItems } from "../reading_plan_presenters";
import {
  allowedReadingPlanStatuses,
  readingPlanContentIsLocked,
  readingPlanCountMessage,
  readingPlanDayIsEditable,
  readingPlanVisibilityAllowsUserType
} from "../reading_plan_ui_rules";
import {
  createReadingPlanAssignmentForm,
  createReadingPlanForm,
  fillReadingPlanForm,
  readingPlanCommandTargetsSelection,
  resetReadingPlanAssignmentTarget,
  resetReadingPlanForm
} from "../reading_plan_workspace_models";
import { useReadingPlanDayForm } from "./use_reading_plan_day_form";
import { useReadingPlanQueries } from "./use_reading_plan_queries";

type PlanSaveIntent =
  | { planId: null; payload: ReadingPlanCreateRequest; type: "create" }
  | { planId: string; payload: ReadingPlanUpdateRequest; type: "update" };

type DaySaveIntent = {
  planId: string;
  payload: ReadingPlanDayUpsertRequest;
};

type AssignmentCreateIntent = {
  planId: string;
  payload: ReadingPlanAssignmentCreateRequest;
};

export function useReadingPlansPage() {
  const queryClient = useQueryClient();
  const authStore = useAdminAuthStore();
  const { t } = useI18n();
  const toast = useAdminToast();
  const selectedPlan = ref<ReadingPlan | null>(null);
  const activePanel = ref<"days" | "assignments">("days");
  const reportFailure = useCommandFailure(t);
  const planErrorMessage = ref("");
  const dayErrorMessage = ref("");
  const assignmentErrorMessage = ref("");
  const planForm = reactive(createReadingPlanForm());
  const assignmentForm = reactive(createReadingPlanAssignmentForm());
  // A member is picked by name and an App installation is typed; one is
  // never kept as the other.
  watch(
    () => assignmentForm.userType,
    () => {
      assignmentForm.userId = "";
    }
  );
  const queries = useReadingPlanQueries(selectedPlan);
  const {
    clearAfterSave: clearDayAfterSave,
    dayCheck,
    dayForm,
    dayNumberTyped,
    resetForNewPlan: resetDayFormForNewPlan,
    resetForPlan: resetDayFormForPlan,
    syncForPlan: syncDayFormForPlan
  } = useReadingPlanDayForm(selectedPlan, queries.daysQuery.data, t);
  const editor = useDrawerDirtyGuard({
    forms: {
      plan: () => planForm,
      // The page itself fills in the next free day number; a typed one counts.
      day: () => ({
        ...dayForm,
        dayNumber: dayNumberTyped.value ? dayForm.dayNumber : null
      }),
      assignment: () => assignmentForm
    }
  });

  const canManage = computed(() => authStore.can("reading_plans:manage"));
  const planCheck = useFormCheck(() => ({
    title: planForm.title.trim() ? null : t("form.required"),
    durationDays: readingPlanCountMessage(t, planForm.durationDays)
  }));
  const planContentLocked = computed(() =>
    readingPlanContentIsLocked(selectedPlan.value?.status)
  );
  const allowedPlanStatuses = computed(() =>
    allowedReadingPlanStatuses(selectedPlan.value?.status)
  );
  const planStructureLocked = computed(
    () =>
      Boolean(selectedPlan.value) &&
      (!queries.assignmentPresenceQuery.isSuccess.value ||
        (queries.assignmentPresenceQuery.data.value?.items.length ?? 0) > 0)
  );
  // The plan's state, not its fields, decides whether days can change and
  // whether it can be assigned; those buttons stay greyed while the plan
  // does not allow them, since no field the admin fills in can change that.
  const daysEditable = computed(
    () =>
      Boolean(selectedPlan.value) &&
      !planStructureLocked.value &&
      readingPlanDayIsEditable(selectedPlan.value?.status)
  );
  const planAssignable = computed(
    () => selectedPlan.value?.status === "published"
  );
  const assignmentCheck = useFormCheck(() => ({
    userType: readingPlanVisibilityAllowsUserType(
      selectedPlan.value?.visibility,
      assignmentForm.userType
    )
      ? null
      : t("readingPlans.membersOnly"),
    userId: assignmentForm.userId.trim()
      ? null
      : t(assignmentForm.userType === "member" ? "form.choose" : "form.required")
  }));
  const localeItems = computed(() => [
    { title: t("locale.zh-Hans"), value: "zh-Hans" },
    { title: t("locale.zh-Hant"), value: "zh-Hant" },
    { title: t("locale.en"), value: "en" },
    { title: t("locale.es"), value: "es" }
  ]);

  const plansErrorMessage = queryErrorMessage(
    queries.plansInitialError,
    "common.error"
  );
  const plansRefreshErrorMessage = queryErrorMessage(
    queries.plansRefreshError,
    "readingPlans.libraryRefreshFailed"
  );
  const daysErrorMessage = queryErrorMessage(
    queries.daysInitialError,
    "common.error"
  );
  const daysRefreshErrorMessage = queryErrorMessage(
    queries.daysRefreshError,
    "readingPlans.daysRefreshFailed"
  );
  const assignmentsErrorMessage = queryErrorMessage(
    queries.assignmentsInitialError,
    "common.error"
  );
  const assignmentsRefreshErrorMessage = queryErrorMessage(
    queries.assignmentsRefreshError,
    "readingPlans.assignmentsRefreshFailed"
  );

  const savePlanMutation = useMutation({
    mutationFn: (intent: PlanSaveIntent) =>
      intent.type === "create"
        ? createReadingPlan(intent.payload)
        : updateReadingPlan(intent.planId, intent.payload),
    onSuccess: async (plan, intent) => {
      toast.success(t("action.saved"));
      if (planSaveIsOpen(intent)) selectPlan(plan);
      await queryClient.invalidateQueries({ queryKey: ["reading-plans"] });
      // Chosen again from the old list meanwhile, it still shows the old plan.
      if (selectedPlan.value?.id === plan.id) selectPlan(plan);
    },
    // The form keeps its submission id, so saving again cannot add a second
    // plan. When that id already created another plan, the list reloads and
    // the form keeps what was typed under a new id.
    onError: (error, intent) => {
      reportFailure(
        error,
        planSaveIsOpen(intent),
        (message) => (planErrorMessage.value = message)
      );
      if (intent.type === "create") {
        renewRefusedSubmission(planForm, intent.payload.clientRequestId, error);
        if (isApiRequestError(error) && error.nextAction === "refresh") {
          void queryClient.invalidateQueries({ queryKey: ["reading-plans"] });
        }
      }
    }
  });

  const upsertDayMutation = useMutation({
    mutationFn: (intent: DaySaveIntent) =>
      upsertReadingPlanDay(intent.planId, intent.payload),
    onSuccess: async (_day, intent) => {
      toast.success(t("action.saved"));
      if (selectedPlan.value?.id === intent.planId) {
        clearDayAfterSave();
        editor.markClean("day");
      }
      await queryClient.invalidateQueries({
        queryKey: ["reading-plan-days", intent.planId]
      });
      await queryClient.invalidateQueries({ queryKey: ["reading-plans"] });
    },
    onError: (error, intent) =>
      reportFailure(
        error,
        selectedPlan.value?.id === intent.planId,
        (message) => (dayErrorMessage.value = message)
      )
  });

  const createAssignmentMutation = useMutation({
    mutationFn: (intent: AssignmentCreateIntent) =>
      createReadingPlanAssignment(intent.payload),
    onSuccess: async (_assignment, intent) => {
      toast.success(t("action.saved"));
      if (selectedPlan.value?.id === intent.planId) {
        resetReadingPlanAssignmentTarget(assignmentForm, intent.planId);
        editor.markClean("assignment");
        assignmentCheck.reset();
      }
      await queryClient.invalidateQueries({
        queryKey: ["reading-plan-assignments", intent.planId]
      });
      await queryClient.invalidateQueries({
        queryKey: ["reading-plan-assignment-presence", intent.planId]
      });
    },
    onError: (error, intent) =>
      reportFailure(
        error,
        selectedPlan.value?.id === intent.planId,
        (message) => (assignmentErrorMessage.value = message)
      )
  });

  function queryErrorMessage(
    error: { value: unknown },
    fallbackKey: string
  ) {
    return computed(() =>
      error.value
        ? formatApiErrorMessage(error.value, t, t(fallbackKey))
        : ""
    );
  }

  /** Whether the editor shows what a save was sent for: that plan, or that same new one. */
  function planSaveIsOpen(intent: PlanSaveIntent) {
    return (
      readingPlanCommandTargetsSelection(
        selectedPlan.value?.id ?? null,
        intent.planId
      ) &&
      (intent.type === "update" ||
        intent.payload.clientRequestId === planForm.clientRequestId)
    );
  }

  function selectPlan(plan: ReadingPlan) {
    clearCommandErrors();
    const planChanged = selectedPlan.value?.id !== plan.id;
    selectedPlan.value = plan;
    fillReadingPlanForm(planForm, plan);
    planCheck.reset();
    editor.markClean("plan");
    // Saving the plan leaves a day or assignment being filled in alone.
    if (!planChanged) {
      syncDayFormForPlan(plan);
      return;
    }
    resetReadingPlanAssignmentTarget(assignmentForm, plan.id);
    assignmentCheck.reset();
    resetDayFormForPlan(plan);
    editor.markClean();
  }

  function newPlan() {
    clearCommandErrors();
    selectedPlan.value = null;
    activePanel.value = "days";
    resetReadingPlanForm(planForm);
    planCheck.reset();
    resetReadingPlanAssignmentTarget(assignmentForm, "");
    assignmentCheck.reset();
    resetDayFormForNewPlan();
    editor.markClean();
  }

  function savePlan() {
    if (
      !canManage.value ||
      savePlanMutation.isPending.value ||
      !planCheck.check()
    ) {
      return;
    }
    planErrorMessage.value = "";
    const plan = selectedPlan.value;
    savePlanMutation.mutate(
      plan
        ? {
            type: "update",
            planId: plan.id,
            payload: readingPlanUpdatePayload(planForm)
          }
        : {
            type: "create",
            planId: null,
            payload: readingPlanCreatePayload(planForm)
          }
    );
  }

  function saveDay() {
    if (
      !canManage.value ||
      !selectedPlan.value ||
      !daysEditable.value ||
      upsertDayMutation.isPending.value ||
      !dayCheck.check()
    ) {
      return;
    }
    dayErrorMessage.value = "";
    upsertDayMutation.mutate({
      planId: selectedPlan.value.id,
      payload: readingPlanDayPayload(dayForm)
    });
  }

  function assignPlan() {
    if (
      !canManage.value ||
      !selectedPlan.value ||
      !planAssignable.value ||
      createAssignmentMutation.isPending.value ||
      !assignmentCheck.check()
    ) {
      return;
    }
    assignmentErrorMessage.value = "";
    createAssignmentMutation.mutate({
      planId: selectedPlan.value.id,
      payload: readingPlanAssignmentPayload(
        selectedPlan.value.id,
        assignmentForm
      )
    });
  }

  function clearCommandErrors() {
    planErrorMessage.value = "";
    dayErrorMessage.value = "";
    assignmentErrorMessage.value = "";
  }

  return {
    activePanel,
    allowedPlanStatuses,
    assignmentFilterState: queries.assignmentFilterState,
    planFilterState: queries.planFilterState,
    assignPlan,
    assignmentErrorMessage,
    assignmentErrors: assignmentCheck.errors,
    assignmentFilters: queries.assignmentFilters,
    assignmentForm,
    assignmentPages: queries.assignmentPages,
    assignments: queries.assignments,
    assignmentsErrorMessage,
    assignmentsQuery: queries.assignmentsQuery,
    assignmentsRefreshErrorMessage,
    assignmentSourceTypeItems: computed(() =>
      readingPlanLabelItems(t, "source", readingPlanAssignmentSourceTypeOptions)
    ),
    assignmentStatusItems: computed(() =>
      readingPlanLabelItems(t, "assignmentStatus", readingPlanAssignmentStatusOptions, t("common.all"))
    ),
    assignmentUserTypeItems: computed(() =>
      readingPlanLabelItems(t, "userType", readingPlanUserTypeOptions)
    ),
    canPickMember: computed(() => authStore.can("users:read")),
    canManage,
    createAssignmentMutation,
    dayErrorMessage,
    dayErrors: dayCheck.errors,
    dayForm,
    daysEditable,
    days: queries.days,
    daysErrorMessage,
    daysQuery: queries.daysQuery,
    daysRefreshErrorMessage,
    editor,
    filters: queries.filters,
    localeItems,
    newPlan: () => editor.requestLeave(newPlan),
    planAssignable,
    planContentLocked,
    planErrorMessage,
    planErrors: planCheck.errors,
    planForm,
    planPages: queries.planPages,
    plans: queries.plans,
    plansErrorMessage,
    plansQuery: queries.plansQuery,
    plansRefreshErrorMessage,
    planStructureLocked,
    readingPlanStatusOptions,
    readingPlanVisibilityOptions,
    saveDay,
    savePlan,
    savePlanMutation,
    selectedPlan,
    selectPlan: (plan: ReadingPlan) =>
      editor.requestLeave(
        () => selectPlan(plan),
        plan.id === selectedPlan.value?.id ? ["plan"] : undefined
      ),
    t,
    upsertDayMutation
  };
}
