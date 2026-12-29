import type {
  ServingAdminAssignmentCreateRequest,
  ServingAdminAvailabilityCreateRequest,
  ServingAssignment,
  ServingAssignmentStatus,
  ServingRoleCreateRequest,
  ServingRole,
  ServingStatus,
  ServingTeam,
  ServingTeamCreateRequest
} from "@mbc/api-contracts";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, ref } from "vue";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import {
  createServingAssignment,
  createServingAvailability,
  createServingRole,
  createServingTeam,
  updateServingAssignment,
  updateServingCheckIn,
  updateServingRole,
  updateServingTeam
} from "@/core/api/serving";
import {
  renewRefusedSubmission,
  renewUsedSubmission
} from "@/core/api/submission_id";
import { useAdminAuthStore } from "@/core/auth/auth_store";
import { useI18n } from "@/core/i18n/i18n";
import { useAdminToast } from "@/core/ui/use_admin_toast";
import {
  assignmentPayload,
  availabilityPayload,
  checkInPayload,
  createAssignmentForm,
  createAvailabilityForm,
  createCheckInForm,
  createRoleForm,
  createTeamForm,
  rolePayload,
  sameServingPayload,
  teamPayload,
  type ServingCheckInIntent
} from "../serving_workspace_models";
import { useServingDialogs } from "./use_serving_dialogs";
import {
  useServingMutationFeedback,
  type ServingMutationContext
} from "./use_serving_mutation_feedback";
import { useServingWorkspaceState } from "./use_serving_workspace_state";

export function useServingPage() {
  const queryClient = useQueryClient();
  const authStore = useAdminAuthStore();
  const { t } = useI18n();
  const toast = useAdminToast();
  const workspace = useServingWorkspaceState(t);
  const canManage = computed(() => authStore.can("serving:manage"));
  const successMessage = ref("");
  const mutationFeedback = useServingMutationFeedback(successMessage, t);
  const { closeDialog, dialog, finishDialog, openDialog } = useServingDialogs(
    workspace,
    mutationFeedback
  );
  const setupCommandErrorMessage = mutationFeedback.messageFor(
    "team-update",
    "role-update"
  );
  const teamCreateErrorMessage = mutationFeedback.messageFor("team-create");
  const roleCreateErrorMessage = mutationFeedback.messageFor("role-create");
  const assignmentsCommandErrorMessage =
    mutationFeedback.messageFor("assignment-update");
  const assignmentCreateErrorMessage =
    mutationFeedback.messageFor("assignment-create");
  const availabilityCommandErrorMessage =
    mutationFeedback.messageFor("availability-create");
  const checkInsCommandErrorMessage = mutationFeedback.messageFor("check-in");
  const successVisible = computed({
    get: () => successMessage.value.length > 0,
    set: (visible: boolean) => {
      if (!visible) successMessage.value = "";
    }
  });

  /** One notice per save; a later command's own words are not replaced. */
  function notifySaved(
    context: ServingMutationContext | undefined,
    message: string
  ) {
    if (!mutationFeedback.succeed(context, message)) {
      toast.success(t("action.saved"));
    }
  }

  function assertManage() {
    if (!canManage.value) {
      throw new Error(t("Serving manage access required"));
    }
  }
  async function invalidate(...keys: string[]) {
    await Promise.all(
      keys.map((key) => queryClient.invalidateQueries({ queryKey: [key] }))
    );
  }

  // A form keeps its submission id, so saving again cannot add a second
  // record. When that id already created another one, its list reloads and
  // the form keeps what was typed under a new id.
  function captureCreateError(
    form: { clientRequestId: string },
    listKey: string
  ) {
    return (
      error: unknown,
      input: { clientRequestId: string },
      context: ServingMutationContext | undefined
    ) => {
      if (renewRefusedSubmission(form, input.clientRequestId, error)) {
        void invalidate(listKey);
      }
      mutationFeedback.capture(error, input, context);
    };
  }

  const createTeamMutation = useMutation({
    onMutate: () => mutationFeedback.begin("team-create"),
    mutationFn: (input: ServingTeamCreateRequest) => {
      assertManage();
      return createServingTeam(input);
    },
    onSuccess: async (team, input, context) => {
      if (mutationFeedback.isCurrent(context)) {
        if (sameServingPayload(teamPayload(workspace.teamForm), input)) {
          Object.assign(workspace.teamForm, createTeamForm());
          workspace.teamCheck.reset();
          finishDialog("team");
        }
        if (!workspace.roleForm.teamId) {
          workspace.roleForm.teamId = team.id;
        }
        if (!workspace.assignmentForm.teamId) {
          workspace.assignmentForm.teamId = team.id;
        }
      }
      notifySaved(context, t("Team created."));
      renewUsedSubmission(workspace.teamForm, input.clientRequestId);
      await invalidate("serving-teams");
    },
    onError: captureCreateError(workspace.teamForm, "serving-teams")
  });
  const updateTeamMutation = useMutation({
    onMutate: () => mutationFeedback.begin("team-update"),
    mutationFn: (input: { teamId: string; status: ServingStatus }) => {
      assertManage();
      return updateServingTeam(input.teamId, { status: input.status });
    },
    onSuccess: async (_team, _input, context) => {
      notifySaved(context, t("Team updated."));
      await invalidate("serving-teams");
    },
    onError: mutationFeedback.capture
  });
  const createRoleMutation = useMutation({
    onMutate: () => mutationFeedback.begin("role-create"),
    mutationFn: (input: ServingRoleCreateRequest) => {
      assertManage();
      return createServingRole(input);
    },
    onSuccess: async (role, input, context) => {
      if (mutationFeedback.isCurrent(context)) {
        if (sameServingPayload(rolePayload(workspace.roleForm), input)) {
          Object.assign(workspace.roleForm, createRoleForm(), {
            teamId: role.teamId
          });
          workspace.roleCheck.reset();
          finishDialog("role");
        }
        if (!workspace.assignmentForm.teamId && !workspace.assignmentForm.roleId) {
          workspace.assignmentForm.teamId = role.teamId;
          workspace.assignmentForm.roleId = role.id;
        }
      }
      notifySaved(context, t("Role created."));
      renewUsedSubmission(workspace.roleForm, input.clientRequestId);
      await invalidate("serving-roles");
    },
    onError: captureCreateError(workspace.roleForm, "serving-roles")
  });
  const updateRoleMutation = useMutation({
    onMutate: () => mutationFeedback.begin("role-update"),
    mutationFn: (input: { roleId: string; status: ServingStatus }) => {
      assertManage();
      return updateServingRole(input.roleId, { status: input.status });
    },
    onSuccess: async (_role, _input, context) => {
      notifySaved(context, t("Role updated."));
      await invalidate("serving-roles");
    },
    onError: mutationFeedback.capture
  });
  const createAssignmentMutation = useMutation({
    onMutate: () => mutationFeedback.begin("assignment-create"),
    mutationFn: (input: ServingAdminAssignmentCreateRequest) => {
      assertManage();
      return createServingAssignment(input);
    },
    onSuccess: async (_assignment, input, context) => {
      if (
        mutationFeedback.isCurrent(context) &&
        sameServingPayload(assignmentPayload(workspace.assignmentForm), input)
      ) {
        Object.assign(workspace.assignmentForm, createAssignmentForm(), {
          roleId: input.roleId,
          teamId: input.teamId,
          userId: input.userId
        });
        workspace.assignmentCheck.reset();
        workspace.editor.markClean("assignment");
        finishDialog("assignment");
      }
      notifySaved(context, t("Assignment created."));
      renewUsedSubmission(workspace.assignmentForm, input.clientRequestId);
      await invalidate("serving-assignments");
    },
    onError: captureCreateError(workspace.assignmentForm, "serving-assignments")
  });
  const updateAssignmentMutation = useMutation({
    onMutate: () => mutationFeedback.begin("assignment-update"),
    mutationFn: (input: {
      assignmentId: string;
      status: ServingAssignmentStatus;
    }) => {
      assertManage();
      return updateServingAssignment(input.assignmentId, {
        status: input.status
      });
    },
    onSuccess: async (_assignment, _input, context) => {
      notifySaved(context, t("Assignment updated."));
      await invalidate("serving-assignments");
    },
    onError: mutationFeedback.capture
  });
  const createAvailabilityMutation = useMutation({
    onMutate: () => mutationFeedback.begin("availability-create"),
    mutationFn: (input: ServingAdminAvailabilityCreateRequest) => {
      assertManage();
      return createServingAvailability(input);
    },
    onSuccess: async (_record, input, context) => {
      if (
        mutationFeedback.isCurrent(context) &&
        sameServingPayload(availabilityPayload(workspace.availabilityForm), input)
      ) {
        Object.assign(workspace.availabilityForm, createAvailabilityForm(), {
          userId: input.userId
        });
        workspace.availabilityCheck.reset();
        workspace.editor.markClean("availability");
        finishDialog("availability");
      }
      notifySaved(context, t("Availability saved."));
      renewUsedSubmission(workspace.availabilityForm, input.clientRequestId);
      await invalidate("serving-availability");
    },
    onError: captureCreateError(workspace.availabilityForm, "serving-availability")
  });
  const updateCheckInMutation = useMutation({
    onMutate: () => mutationFeedback.begin("check-in"),
    mutationFn: (input: ServingCheckInIntent) => {
      assertManage();
      return updateServingCheckIn(input.assignmentId, {
        status: input.status,
        note: input.note
      });
    },
    onSuccess: async (_record, input, context) => {
      if (
        mutationFeedback.isCurrent(context) &&
        sameServingPayload(checkInPayload(workspace.checkInForm), input)
      ) {
        Object.assign(workspace.checkInForm, createCheckInForm());
        workspace.checkInCheck.reset();
        finishDialog("checkIn");
      }
      notifySaved(context, t("Arrival status saved."));
      await invalidate("serving-check-ins");
    },
    onError: mutationFeedback.capture
  });

  const setupQueries = [workspace.teamsQuery, workspace.rolesQuery];
  const assignmentQueries = [
    workspace.assignmentsQuery,
    workspace.membersQuery,
    workspace.teamsQuery,
    workspace.rolesQuery
  ];
  const availabilityQueries = [
    workspace.availabilityQuery,
    workspace.membersQuery
  ];
  const checkInQueries = [
    workspace.checkInsQuery,
    workspace.assignmentDirectoryQuery,
    workspace.checkInDirectoryQuery,
    workspace.membersQuery
  ];
  const setupErrorMessage = computed(() =>
    formatQueryError(setupQueries, false)
  );
  const setupRefreshErrorMessage = computed(() =>
    formatQueryError(setupQueries, true)
  );
  const assignmentsErrorMessage = computed(() =>
    formatQueryError(assignmentQueries, false)
  );
  const assignmentsRefreshErrorMessage = computed(() =>
    formatQueryError(assignmentQueries, true)
  );
  const availabilityErrorMessage = computed(() =>
    formatQueryError(availabilityQueries, false)
  );
  const availabilityRefreshErrorMessage = computed(() =>
    formatQueryError(availabilityQueries, true)
  );
  const checkInsErrorMessage = computed(() =>
    formatQueryError(checkInQueries, false)
  );
  const checkInsRefreshErrorMessage = computed(() =>
    formatQueryError(checkInQueries, true)
  );

  function formatQueryError(
    queries: Array<{
      data: { value: unknown };
      error: { value: unknown };
    }>,
    forRefresh: boolean
  ) {
    const error = queries.find(
      (query) =>
        query.error.value != null &&
        (query.data.value !== undefined) === forRefresh
    )?.error.value;
    return formatApiErrorMessage(error ?? null, t);
  }

  function mutateWhen(allowed: boolean, action: () => void) {
    if (canManage.value && allowed) action();
  }
  // A form is checked last, after the permission and pending guards, so a
  // press on an unready form marks what is missing instead of saving.
  function submitChecked(
    pending: boolean,
    form: { check: () => boolean },
    action: () => void
  ) {
    if (canManage.value && !pending && form.check()) action();
  }
  function updateTeamStatus(team: ServingTeam, status: ServingStatus) {
    mutateWhen(!updateTeamMutation.isPending.value, () =>
      updateTeamMutation.mutate({ teamId: team.id, status })
    );
  }
  function updateRoleStatus(role: ServingRole, status: ServingStatus) {
    mutateWhen(!updateRoleMutation.isPending.value, () =>
      updateRoleMutation.mutate({ roleId: role.id, status })
    );
  }
  function updateAssignmentStatus(
    assignment: ServingAssignment,
    status: ServingAssignmentStatus
  ) {
    mutateWhen(!updateAssignmentMutation.isPending.value, () =>
      updateAssignmentMutation.mutate({ assignmentId: assignment.id, status })
    );
  }
  async function refreshAll() {
    await Promise.all([
      workspace.membersQuery.refetch(),
      workspace.teamsQuery.refetch(),
      workspace.rolesQuery.refetch(),
      workspace.assignmentsQuery.refetch(),
      workspace.assignmentDirectoryQuery.refetch(),
      workspace.availabilityQuery.refetch(),
      workspace.checkInsQuery.refetch(),
      workspace.checkInDirectoryQuery.refetch()
    ]);
  }
  async function refreshSetup() {
    await Promise.all([
      workspace.teamsQuery.refetch(),
      workspace.rolesQuery.refetch()
    ]);
  }
  async function refreshAssignments() {
    await Promise.all([
      workspace.assignmentsQuery.refetch(),
      workspace.membersQuery.refetch(),
      workspace.teamsQuery.refetch(),
      workspace.rolesQuery.refetch()
    ]);
  }
  async function refreshAvailability() {
    await Promise.all([
      workspace.availabilityQuery.refetch(),
      workspace.membersQuery.refetch()
    ]);
  }
  async function refreshCheckIns() {
    await Promise.all([
      workspace.checkInsQuery.refetch(),
      workspace.assignmentDirectoryQuery.refetch(),
      workspace.checkInDirectoryQuery.refetch(),
      workspace.membersQuery.refetch()
    ]);
  }

  return {
    ...workspace,
    assignmentCreateErrorMessage,
    closeDialog,
    dialog,
    openDialog,
    roleCreateErrorMessage,
    teamCreateErrorMessage,
    assignmentErrors: workspace.assignmentCheck.errors,
    assignmentsCommandErrorMessage,
    assignmentsErrorMessage,
    assignmentsRefreshErrorMessage,
    availabilityCommandErrorMessage,
    availabilityErrors: workspace.availabilityCheck.errors,
    availabilityErrorMessage,
    availabilityRefreshErrorMessage,
    canManage,
    checkInErrors: workspace.checkInCheck.errors,
    checkInsCommandErrorMessage,
    checkInsErrorMessage,
    checkInsRefreshErrorMessage,
    createAssignment: () =>
      submitChecked(
        createAssignmentMutation.isPending.value,
        workspace.assignmentCheck,
        () => {
          const payload = assignmentPayload(workspace.assignmentForm);
          if (payload) createAssignmentMutation.mutate(payload);
        }
      ),
    createAssignmentMutation,
    createAvailability: () =>
      submitChecked(
        createAvailabilityMutation.isPending.value,
        workspace.availabilityCheck,
        () => {
          const payload = availabilityPayload(workspace.availabilityForm);
          if (payload) createAvailabilityMutation.mutate(payload);
        }
      ),
    createAvailabilityMutation,
    createRole: () =>
      submitChecked(createRoleMutation.isPending.value, workspace.roleCheck, () =>
        createRoleMutation.mutate(rolePayload(workspace.roleForm))
      ),
    createRoleMutation,
    createTeam: () =>
      submitChecked(createTeamMutation.isPending.value, workspace.teamCheck, () =>
        createTeamMutation.mutate(teamPayload(workspace.teamForm))
      ),
    createTeamMutation,
    refreshAll,
    refreshAssignments,
    refreshAvailability,
    refreshCheckIns,
    refreshSetup,
    roleErrors: workspace.roleCheck.errors,
    saveCheckIn: () =>
      submitChecked(
        updateCheckInMutation.isPending.value,
        workspace.checkInCheck,
        () => updateCheckInMutation.mutate(checkInPayload(workspace.checkInForm))
      ),
    successMessage,
    successVisible,
    setupCommandErrorMessage,
    setupErrorMessage,
    setupRefreshErrorMessage,
    t,
    teamErrors: workspace.teamCheck.errors,
    updateAssignmentMutation,
    updateAssignmentStatus,
    updateCheckInMutation,
    updateRoleMutation,
    updateRoleStatus,
    updateTeamMutation,
    updateTeamStatus
  };
}
