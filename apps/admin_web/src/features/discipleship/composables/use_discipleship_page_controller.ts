import type {
  DiscipleshipJourney,
  DiscipleshipTaskStatus
} from "@mbc/api-contracts";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref } from "vue";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import {
  createDiscipleshipAssignment,
  createDiscipleshipJourney,
  createDiscipleshipStage,
  createDiscipleshipTask,
  discipleshipAssignmentSourceTypeOptions,
  discipleshipAssignmentStatusOptions,
  discipleshipJourneyStatusOptions,
  discipleshipTaskReferenceTypeOptions,
  discipleshipTaskStatusOptions,
  updateDiscipleshipJourney,
  updateDiscipleshipTaskProgress
} from "@/core/api/discipleship";
import {
  renewRefusedSubmission,
  renewUsedSubmission
} from "@/core/api/submission_id";
import { useAdminAuthStore } from "@/core/auth/auth_store";
import { useI18n } from "@/core/i18n/i18n";
import { useAdminAccountNameOptions } from "@/core/query/use_admin_name_options";
import { useAdminToast } from "@/core/ui/use_admin_toast";
import { useCommandFailure } from "@/core/ui/use_command_failure";
import { useDrawerDirtyGuard } from "@/core/ui/use_drawer_dirty_guard";

import {
  buildDiscipleshipAssignmentPayload,
  buildDiscipleshipJourneyPayload,
  buildDiscipleshipProgressPayload,
  buildDiscipleshipStagePayload,
  buildDiscipleshipTaskPayload,
  createDiscipleshipAssignmentForm,
  createDiscipleshipJourneyForm,
  createDiscipleshipStageForm,
  createDiscipleshipTaskForm,
  discipleshipCommandTargetsJourney,
  resetDiscipleshipAssignmentForm,
  resetDiscipleshipWorkForms,
  type AssignmentCreateIntent,
  type JourneySaveIntent,
  type ProgressUpdateIntent,
  type StageCreateIntent,
  type TaskCreateIntent
} from "../discipleship_workspace_models";
import {
  discipleshipJourneyFilterStatusItems,
  discipleshipLabelItems
} from "../discipleship_presenters";
import { useDiscipleshipFormChecks } from "./use_discipleship_form_checks";
import { useDiscipleshipProgressTarget } from "./use_discipleship_progress_target";
import { useDiscipleshipQueries } from "./use_discipleship_queries";

export function useDiscipleshipPageController() {
  const queryClient = useQueryClient();
  const authStore = useAdminAuthStore();
  const { t } = useI18n();
  const toast = useAdminToast();
  const selectedJourney = ref<DiscipleshipJourney | null>(null);
  const activePanel = ref<"journey" | "assignments">("journey");
  const lastCreatedStageId = ref("");
  const reportFailure = useCommandFailure(t);
  const journeyCommandError = ref("");
  const structureCommandError = ref("");
  const assignmentCommandError = ref("");
  const progressCommandError = ref("");
  const progressCommandErrorAssignmentId = ref("");
  const journeyForm = reactive(createDiscipleshipJourneyForm());
  const stageForm = reactive(createDiscipleshipStageForm());
  const taskForm = reactive(createDiscipleshipTaskForm());
  const assignmentForm = reactive(createDiscipleshipAssignmentForm());
  const queries = useDiscipleshipQueries(selectedJourney);
  const progressTarget = useDiscipleshipProgressTarget({
    journeyId: () => selectedJourney.value?.id,
    assignments: () => queries.assignments.value
  });
  const checks = useDiscipleshipFormChecks(
    { journey: journeyForm, stage: stageForm, task: taskForm, assignment: assignmentForm },
    t
  );

  const editor = useDrawerDirtyGuard({
    forms: {
      journey: () => journeyForm,
      stage: () => stageForm,
      // Adding a stage picks it for the next task.
      task: () => ({ ...taskForm, stageId: null }),
      assignment: () => assignmentForm
    }
  });

  const canManage = computed(() => authStore.can("discipleship:manage"));
  const canPickMember = computed(() => authStore.can("users:read"));
  const canPickNewcomer = computed(() => authStore.can("newcomers:read"));
  const { options: adminAccountOptions } = useAdminAccountNameOptions(canPickMember);
  const assigneeOptions = computed(() =>
    canPickMember.value ? adminAccountOptions.value : null
  );
  const savingJourney = computed(() => saveJourneyMutation.isPending.value);
  const savingStage = computed(() => createStageMutation.isPending.value);
  const savingTask = computed(() => createTaskMutation.isPending.value);
  const savingAssignment = computed(
    () => createAssignmentMutation.isPending.value
  );
  const progressSaving = computed(
    () => updateTaskProgressMutation.isPending.value
  );
  const hasSelectedJourney = computed(() => Boolean(selectedJourney.value));
  // Stages and tasks are added to a chosen journey whose structure loaded.
  const structureReady = computed(
    () => hasSelectedJourney.value && !queries.structureInitialError.value
  );
  // Only an active journey takes new assignments.
  const journeyActive = computed(() => selectedJourney.value?.status === "active");

  const listErrorMessage = queryErrorMessage(queries.journeysInitialError, "common.error");
  const listRefreshErrorMessage = queryErrorMessage(
    queries.journeysRefreshError,
    "discipleship.libraryRefreshFailed"
  );
  const structureErrorMessage = queryErrorMessage(queries.structureInitialError, "common.error");
  const structureRefreshErrorMessage = queryErrorMessage(
    queries.structureRefreshError,
    "discipleship.structureRefreshFailed"
  );
  const assignmentsErrorMessage = queryErrorMessage(
    queries.assignmentsInitialError,
    "common.error"
  );
  const assignmentsRefreshErrorMessage = queryErrorMessage(
    queries.assignmentsRefreshError,
    "discipleship.assignmentsRefreshFailed"
  );

  const saveJourneyMutation = useMutation({
    mutationFn: (intent: JourneySaveIntent) => intent.type === "create"
      ? createDiscipleshipJourney(intent.payload)
      : updateDiscipleshipJourney(intent.journeyId, intent.payload),
    onSuccess: async (journey, intent) => {
      toast.success(t("action.saved"));
      if (saveIsOpen(journeyForm, intent)) selectJourney(journey);
      await queryClient.invalidateQueries({ queryKey: ["discipleship-journeys"] });
      // Chosen again from the old list meanwhile, it still shows the old journey.
      if (selectedJourney.value?.id === journey.id) selectJourney(journey);
    },
    onError: captureCreateError(journeyForm, journeyCommandError, "discipleship-journeys")
  });

  const createStageMutation = useMutation({
    mutationFn: (intent: StageCreateIntent) =>
      createDiscipleshipStage(intent.journeyId, intent.payload),
    onSuccess: async (stage, intent) => {
      toast.success(t("action.saved"));
      if (commandTargetsSelection(intent.journeyId)) {
        lastCreatedStageId.value = stage.id;
        taskForm.stageId = stage.id;
        renewUsedSubmission(stageForm, intent.payload.clientRequestId);
        stageForm.title = "";
        stageForm.description = "";
        stageForm.position += 1;
        checks.stage.reset();
        editor.markClean("stage");
      }
      await invalidateJourneyQuery("discipleship-stages", intent.journeyId);
    },
    onError: captureCreateError(stageForm, structureCommandError, "discipleship-stages")
  });

  const createTaskMutation = useMutation({
    mutationFn: (intent: TaskCreateIntent) =>
      createDiscipleshipTask(intent.journeyId, intent.payload),
    onSuccess: async (_task, intent) => {
      toast.success(t("action.saved"));
      if (commandTargetsSelection(intent.journeyId)) {
        renewUsedSubmission(taskForm, intent.payload.clientRequestId);
        taskForm.title = "";
        taskForm.description = "";
        taskForm.referenceId = "";
        taskForm.position += 1;
        checks.task.reset();
        editor.markClean("task");
      }
      await Promise.all([
        invalidateJourneyQuery("discipleship-tasks", intent.journeyId),
        invalidateJourneyQuery("discipleship-assignments", intent.journeyId)
      ]);
    },
    onError: captureCreateError(taskForm, structureCommandError, "discipleship-tasks")
  });

  const createAssignmentMutation = useMutation({
    mutationFn: (intent: AssignmentCreateIntent) =>
      createDiscipleshipAssignment(intent.payload),
    onSuccess: async (_assignment, intent) => {
      toast.success(t("action.saved"));
      if (commandTargetsSelection(intent.journeyId)) {
        resetAssignmentForm(intent.journeyId);
      }
      await invalidateJourneyQuery(
        "discipleship-assignments",
        intent.journeyId
      );
    },
    onError: captureCreateError(
      assignmentForm,
      assignmentCommandError,
      "discipleship-assignments"
    )
  });

  const updateTaskProgressMutation = useMutation({
    mutationFn: (intent: ProgressUpdateIntent) =>
      updateDiscipleshipTaskProgress(
        intent.assignmentId,
        intent.taskId,
        intent.payload
      ),
    onSuccess: async (progress, intent) => {
      toast.success(t("action.saved"));
      progressTarget.showSavedProgress(progress);
      await invalidateJourneyQuery(
        "discipleship-assignments",
        intent.journeyId
      );
    },
    onError: (error, intent) =>
      reportFailure(
        error,
        commandTargetsSelection(intent.journeyId) &&
          progressTarget.isProgressOpen(intent.assignmentId),
        (message) => {
          progressCommandError.value = message;
          progressCommandErrorAssignmentId.value = intent.assignmentId;
        }
      )
  });

  function queryErrorMessage(error: { value: unknown }, fallbackKey: string) {
    return computed(() =>
      error.value
        ? formatApiErrorMessage(error.value, t, t(fallbackKey))
        : ""
    );
  }

  function commandTargetsSelection(journeyId: string | null) {
    return discipleshipCommandTargetsJourney(
      selectedJourney.value?.id ?? null,
      journeyId
    );
  }

  /** Whether the editor shows what a save was sent for: that journey, or that same new one. */
  function saveIsOpen(
    form: { clientRequestId: string },
    { journeyId, payload }: { journeyId: string | null; payload: object }
  ) {
    return (
      commandTargetsSelection(journeyId) &&
      (journeyId !== null ||
        ("clientRequestId" in payload &&
          payload.clientRequestId === form.clientRequestId))
    );
  }

  // A form keeps its submission id, so saving again cannot add a second
  // record. When that id already created another one, its list reloads and
  // the form keeps what was typed under a new id.
  function captureCreateError(
    form: { clientRequestId: string },
    target: { value: string },
    listKey: string
  ) {
    return (error: unknown, intent: { journeyId: string | null; payload: object }) => {
      const { payload } = intent;
      reportFailure(
        error,
        intent.journeyId === null
          ? saveIsOpen(form, intent)
          : commandTargetsSelection(intent.journeyId),
        (message) => (target.value = message)
      );
      if (
        "clientRequestId" in payload &&
        renewRefusedSubmission(form, String(payload.clientRequestId), error)
      ) {
        void queryClient.invalidateQueries({ queryKey: [listKey] });
      }
    };
  }

  function invalidateJourneyQuery(key: string, journeyId: string) {
    return queryClient.invalidateQueries({ queryKey: [key, journeyId] });
  }

  function selectJourney(journey: DiscipleshipJourney) {
    clearCommandErrors();
    const journeyChanged = selectedJourney.value?.id !== journey.id;
    selectedJourney.value = journey;
    checks.journey.reset();
    Object.assign(journeyForm, {
      title: journey.title,
      description: journey.description,
      status: journey.status
    });
    editor.markClean("journey");
    if (journeyChanged) {
      resetJourneyWorkForms();
      resetAssignmentForm(journey.id);
    } else {
      assignmentForm.journeyId = journey.id;
    }
  }

  function newJourney() {
    clearCommandErrors();
    selectedJourney.value = null;
    activePanel.value = "journey";
    resetJourneyWorkForms();
    checks.journey.reset();
    Object.assign(journeyForm, createDiscipleshipJourneyForm());
    editor.markClean("journey");
    resetAssignmentForm("");
  }

  function saveJourney() {
    if (!canManage.value || savingJourney.value || !checks.journey.check()) return;
    journeyCommandError.value = "";
    const journey = selectedJourney.value;
    saveJourneyMutation.mutate(journey
      ? {
          type: "update",
          journeyId: journey.id,
          payload: buildDiscipleshipJourneyPayload(journeyForm)
        }
      : {
          type: "create",
          journeyId: null,
          payload: {
            ...buildDiscipleshipJourneyPayload(journeyForm),
            clientRequestId: journeyForm.clientRequestId
          }
        });
  }

  function addStage() {
    if (!canManage.value || savingStage.value || savingTask.value) return;
    if (!structureReady.value || !selectedJourney.value || !checks.stage.check()) return;
    structureCommandError.value = "";
    createStageMutation.mutate({
      journeyId: selectedJourney.value.id,
      payload: buildDiscipleshipStagePayload(stageForm)
    });
  }

  function addTask() {
    if (!canManage.value || savingTask.value || savingStage.value) return;
    if (!structureReady.value || !selectedJourney.value || !checks.task.check()) return;
    structureCommandError.value = "";
    createTaskMutation.mutate({
      journeyId: selectedJourney.value.id,
      payload: buildDiscipleshipTaskPayload(taskForm)
    });
  }

  function assignJourney() {
    if (!canManage.value || savingAssignment.value || !journeyActive.value) return;
    if (!selectedJourney.value || !checks.assignment.check()) return;
    assignmentCommandError.value = "";
    createAssignmentMutation.mutate({
      journeyId: selectedJourney.value.id,
      payload: buildDiscipleshipAssignmentPayload(assignmentForm, selectedJourney.value.id)
    });
  }

  function updateProgress(input: {
    assignmentId: string;
    taskId: string;
    status: DiscipleshipTaskStatus;
    note: string;
  }) {
    const journey = selectedJourney.value;
    if (
      !canManage.value ||
      progressSaving.value ||
      !journey ||
      !progressTarget.isProgressOpen(input.assignmentId) ||
      !queries.tasks.value.some((task) => task.id === input.taskId)
    ) {
      return;
    }
    progressCommandError.value = "";
    progressCommandErrorAssignmentId.value = "";
    updateTaskProgressMutation.mutate({
      assignmentId: input.assignmentId,
      journeyId: journey.id,
      taskId: input.taskId,
      payload: buildDiscipleshipProgressPayload(input)
    });
  }

  function resetJourneyWorkForms() {
    lastCreatedStageId.value = "";
    resetDiscipleshipWorkForms(stageForm, taskForm);
    checks.stage.reset();
    checks.task.reset();
    editor.markClean("stage");
    editor.markClean("task");
  }

  function resetAssignmentForm(journeyId: string) {
    resetDiscipleshipAssignmentForm(assignmentForm, journeyId);
    checks.assignment.reset();
    editor.markClean("assignment");
  }

  function clearCommandErrors() {
    journeyCommandError.value = "";
    structureCommandError.value = "";
    assignmentCommandError.value = "";
    progressCommandError.value = "";
    progressCommandErrorAssignmentId.value = "";
  }

  return {
    activePanel,
    addStage,
    addTask,
    assignmentFilterState: queries.assignmentFilterState,
    journeyFilterState: queries.journeyFilterState,
    assignmentCommandError,
    assignmentFilters: queries.assignmentFilters,
    assignmentForm,
    assignmentPages: queries.assignmentPages,
    assignments: queries.assignments,
    assignmentsErrorMessage,
    assignmentsPending: queries.assignmentsPending,
    assignmentsRefreshErrorMessage,
    assignmentSourceTypeItems: computed(() =>
      discipleshipLabelItems(t, "source", discipleshipAssignmentSourceTypeOptions)
    ),
    assignmentStatusItems: computed(() =>
      discipleshipLabelItems(t, "assignmentStatus", discipleshipAssignmentStatusOptions, t("common.all"))
    ),
    assignJourney,
    assignmentErrors: checks.assignment.errors,
    canManage,
    canPickMember,
    canPickNewcomer,
    assigneeOptions,
    editor,
    filters: queries.filters,
    hasSelectedJourney,
    journeyActive,
    journeyCommandError,
    journeyErrors: checks.journey.errors,
    journeyForm,
    journeyPages: queries.journeyPages,
    journeys: queries.journeys,
    journeysFetching: queries.journeysQuery.isFetching,
    journeysPending: queries.journeysPending,
    journeyFilterStatusItems: computed(() => discipleshipJourneyFilterStatusItems(t)),
    journeyStatusItems: computed(() =>
      discipleshipLabelItems(t, "journeyStatus", discipleshipJourneyStatusOptions)
    ),
    lastCreatedStageId,
    listErrorMessage,
    listRefreshErrorMessage,
    openProgress: progressTarget.openProgress,
    progressAssignment: progressTarget.progressAssignment,
    progressDrawer: progressTarget.progressDrawer,
    newJourney: () => editor.requestLeave(newJourney),
    progressCommandError,
    progressCommandErrorAssignmentId,
    progressSaving,
    refreshAssignments: queries.assignmentsQuery.refetch,
    refreshJourneys: queries.journeysQuery.refetch,
    refreshStructure: queries.refreshStructure,
    saveJourney,
    savingAssignment,
    savingJourney,
    savingStage,
    savingTask,
    selectedJourney,
    selectJourney: (journey: DiscipleshipJourney) =>
      editor.requestLeave(
        () => selectJourney(journey),
        journey.id === selectedJourney.value?.id ? ["journey"] : undefined
      ),
    stageErrors: checks.stage.errors,
    stageForm,
    stages: queries.stages,
    structureCommandError,
    structureErrorMessage,
    structurePending: queries.structurePending,
    structureRefreshErrorMessage,
    structureReady,
    t,
    taskErrors: checks.task.errors,
    taskForm,
    taskReferenceTypeItems: computed(() =>
      discipleshipLabelItems(t, "reference", discipleshipTaskReferenceTypeOptions)
    ),
    taskStatusItems: computed(() =>
      discipleshipLabelItems(t, "taskStatus", discipleshipTaskStatusOptions)
    ),
    tasks: queries.tasks,
    updateProgress
  };
}
