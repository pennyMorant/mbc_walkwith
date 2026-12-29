import type {
  ReadingPlan,
  ReadingPlanCreateRequest,
  ReadingPlanStatus,
  ReadingPlanUpdateRequest
} from "@mbc/api-contracts";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref, watch } from "vue";

import { formatApiErrorMessage, isApiRequestError } from "@/core/api/api_errors";
import {
  createReadingPlan,
  createReadingPlanAssignment,
  readingPlanAssignmentStatusOptions,
  readingPlanStatusOptions,
  readingPlanVisibilityOptions,
  updateReadingPlan
} from "@/core/api/reading_plans";
import { renewRefusedSubmission } from "@/core/api/submission_id";
import { useAdminAuthStore } from "@/core/auth/auth_store";
import { useI18n } from "@/core/i18n/i18n";
import { refreshAdminNameOptions } from "@/core/query/use_admin_name_options";
import { useAdminToast } from "@/core/ui/use_admin_toast";
import { useCommandFailure } from "@/core/ui/use_command_failure";
import { useDrawerDirtyGuard } from "@/core/ui/use_drawer_dirty_guard";
import { useFormCheck } from "@/core/ui/use_form_check";

import {
  createReadingPlanForm,
  fillReadingPlanForm,
  readingPlanCreatePayload,
  readingPlanUpdatePayload
} from "../reading_plan_form";
import { readingPlanLabelItems } from "../reading_plan_presenters";
import { useReadingPlanQueries } from "./use_reading_plan_queries";
import { useReadingPlanSchedule } from "./use_reading_plan_schedule";

type PlanSaveIntent =
  | { planId: null; payload: ReadingPlanCreateRequest; type: "create" }
  | { planId: string; payload: ReadingPlanUpdateRequest; type: "update" };

type AssignmentCreateIntent = { planId: string; userId: string };

export function useReadingPlansPage() {
  const queryClient = useQueryClient();
  const authStore = useAdminAuthStore();
  const { t } = useI18n();
  const toast = useAdminToast();
  const selectedPlan = ref<ReadingPlan | null>(null);
  const activePanel = ref<"plan" | "assignments">("plan");
  const reportFailure = useCommandFailure(t);
  const planErrorMessage = ref("");
  const assignmentErrorMessage = ref("");
  const planForm = reactive(createReadingPlanForm());
  const assignmentForm = reactive({ userId: "" });
  const schedule = useReadingPlanSchedule(planForm, t);
  const queries = useReadingPlanQueries(selectedPlan);
  const editor = useDrawerDirtyGuard({
    forms: {
      plan: () => ({ ...planForm, days: undefined }),
      days: () => ({ days: planForm.days, range: schedule.range.value }),
      assignment: () => assignmentForm
    }
  });

  const canManage = computed(() => authStore.can("reading_plans:manage"));
  const planCheck = useFormCheck(() => ({
    title: planForm.title.trim() ? null : t("form.required"),
    range: planStructureLocked.value ? null : schedule.rangeMessage.value,
    days: planStructureLocked.value ? null : schedule.daysMessage.value
  }));
  /** A published plan is paused, and an archived one reopened, to change it. */
  const planEditable = computed(
    () =>
      canManage.value &&
      (!selectedPlan.value ||
        selectedPlan.value.status === "draft" ||
        selectedPlan.value.status === "paused")
  );
  // Someone reads it: its days, language and readers stay as they are.
  const planStructureLocked = computed(
    () =>
      Boolean(selectedPlan.value) &&
      (!queries.assignmentPresenceQuery.isSuccess.value ||
        (queries.assignmentPresenceQuery.data.value?.items.length ?? 0) > 0)
  );
  const planAssignable = computed(
    () => selectedPlan.value?.status === "published"
  );
  const assignmentCheck = useFormCheck(() => ({
    userId: assignmentForm.userId ? null : t("form.choose")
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
      const open = planSaveIsOpen(intent);
      if (open) showSaved(plan);
      // Sent without the days, so what the server has is what counts.
      if (open && !intent.payload.days) fillLoadedDays();
      void refreshAdminNameOptions(queryClient);
      await queryClient.invalidateQueries({ queryKey: ["reading-plans"] });
      // Its days load again too; what they replace is what was just saved.
      await queryClient.invalidateQueries({
        queryKey: ["reading-plan-days", plan.id]
      });
      // Chosen again from the old list meanwhile, it still shows the old plan.
      if (selectedPlan.value?.id === plan.id && !editor.isDirty.value) {
        showSaved(plan);
      }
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

  const createAssignmentMutation = useMutation({
    mutationFn: (intent: AssignmentCreateIntent) =>
      createReadingPlanAssignment(intent),
    onSuccess: async (_assignment, intent) => {
      toast.success(t("action.saved"));
      if (selectedPlan.value?.id === intent.planId) {
        assignmentForm.userId = "";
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
      (selectedPlan.value?.id ?? null) === intent.planId &&
      (intent.type === "update" ||
        intent.payload.clientRequestId === planForm.clientRequestId)
    );
  }

  // The days arrive after the plan is chosen, and again after a save. Days
  // being edited stay.
  watch(
    [() => selectedPlan.value?.id, queries.daysQuery.data],
    ([planId, days]) => {
      if (!planId || !days || editor.isFormDirty("days")) return;
      if (days.some((day) => day.planId !== planId)) return;
      schedule.fill(days);
      editor.markClean("days");
    }
  );
  const daysReady = computed(
    () => !selectedPlan.value || queries.daysQuery.isSuccess.value
  );

  /** The form holds what was saved: the plan is the server's from here on. */
  function showSaved(plan: ReadingPlan) {
    clearCommandErrors();
    selectedPlan.value = plan;
    fillReadingPlanForm(planForm, plan);
    planCheck.reset();
    editor.markClean("plan");
    editor.markClean("days");
  }

  function selectPlan(plan: ReadingPlan) {
    if (selectedPlan.value?.id === plan.id) {
      fillLoadedDays();
    } else {
      schedule.fill([]);
      assignmentForm.userId = "";
      editor.markClean("assignment");
      assignmentCheck.reset();
      activePanel.value = "plan";
    }
    showSaved(plan);
  }

  function fillLoadedDays() {
    schedule.fill(queries.daysQuery.data.value ?? []);
    editor.markClean("days");
  }

  function newPlan() {
    clearCommandErrors();
    selectedPlan.value = null;
    activePanel.value = "plan";
    Object.assign(planForm, createReadingPlanForm());
    schedule.fill([]);
    planCheck.reset();
    assignmentForm.userId = "";
    assignmentCheck.reset();
    editor.markClean();
  }

  /** Saves what is in the form, and publishes it when asked to. */
  function sendPlan(publish: boolean) {
    if (
      !planEditable.value ||
      !daysReady.value ||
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
            payload: readingPlanUpdatePayload(
              planForm,
              publish ? "published" : plan.status,
              planStructureLocked.value
            )
          }
        : {
            type: "create",
            planId: null,
            payload: readingPlanCreatePayload(
              planForm,
              publish ? "published" : "draft"
            )
          }
    );
  }

  /** Moves a saved plan on, without the form's edits. */
  function changePlanStatus(status: ReadingPlanStatus) {
    const plan = selectedPlan.value;
    if (!canManage.value || !plan || savePlanMutation.isPending.value) return;
    planErrorMessage.value = "";
    savePlanMutation.mutate({ type: "update", planId: plan.id, payload: { status } });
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
      userId: assignmentForm.userId
    });
  }

  function clearCommandErrors() {
    planErrorMessage.value = "";
    assignmentErrorMessage.value = "";
  }

  return {
    activePanel,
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
    assignmentStatusItems: computed(() =>
      readingPlanLabelItems(t, "assignmentStatus", readingPlanAssignmentStatusOptions, t("common.all"))
    ),
    canPickMember: computed(() => authStore.can("users:read")),
    canManage,
    createAssignmentMutation,
    daysReady,
    daysErrorMessage,
    daysQuery: queries.daysQuery,
    daysRefreshErrorMessage,
    editor,
    filters: queries.filters,
    localeItems,
    newPlan: () => editor.requestLeave(newPlan),
    planAssignable,
    planEditable,
    planErrorMessage,
    planErrors: planCheck.errors,
    planForm,
    planPages: queries.planPages,
    plans: queries.plans,
    plansErrorMessage,
    plansQuery: queries.plansQuery,
    plansRefreshErrorMessage,
    planStructureLocked,
    planStatusItems: computed(() =>
      readingPlanLabelItems(t, "status", readingPlanStatusOptions, t("common.all"))
    ),
    planVisibilityItems: computed(() =>
      readingPlanLabelItems(t, "visibility", readingPlanVisibilityOptions)
    ),
    changePlanStatus: (status: ReadingPlanStatus) =>
      editor.requestLeave(() => changePlanStatus(status), ["plan", "days"]),
    publishPlan: () => sendPlan(true),
    savePlan: () => sendPlan(false),
    savePlanMutation,
    schedule,
    selectedPlan,
    selectPlan: (plan: ReadingPlan) =>
      editor.requestLeave(
        () => selectPlan(plan),
        plan.id === selectedPlan.value?.id ? ["plan", "days"] : undefined
      ),
    t
  };
}
