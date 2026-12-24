import { useQuery } from "@tanstack/vue-query";
import { computed, reactive, watch } from "vue";

import {
  listServingAssignments,
  listServingAvailability,
  listServingCheckIns,
  listServingMembers,
  listServingRoles,
  listServingTeams,
  type ServingAssignmentFilters,
  type ServingAvailabilityFilters,
  type ServingCheckInFilters
} from "@/core/api/serving";
import { useAdminFilters } from "@/core/ui/use_admin_filters";
import { useFormCheck } from "@/core/ui/use_form_check";
import { servingCheckInRequiresReason } from "../serving_presenters";
import {
  createAssignmentForm,
  createAvailabilityForm,
  createCheckInForm,
  createRoleForm,
  createTeamForm,
  servingTimeRangeProblems,
  type ServingTimeRangeProblems
} from "../serving_workspace_models";

export function useServingWorkspaceState(t: (key: string) => string) {
  const teamForm = reactive(createTeamForm());
  const roleForm = reactive(createRoleForm());
  const assignmentForm = reactive(createAssignmentForm());
  const availabilityForm = reactive(createAvailabilityForm());
  const checkInForm = reactive(createCheckInForm());
  const createAssignmentFilters = (): ServingAssignmentFilters => ({
    status: "",
    query: ""
  });
  const createAvailabilityFilters = (): ServingAvailabilityFilters => ({
    status: "",
    userId: ""
  });
  const createCheckInFilters = (): ServingCheckInFilters => ({
    status: "",
    assignmentId: "",
    userId: ""
  });
  const assignmentFilters = reactive(createAssignmentFilters());
  const availabilityFilters = reactive(createAvailabilityFilters());
  const checkInFilters = reactive(createCheckInFilters());
  const assignmentFilterState = useAdminFilters({
    form: assignmentFilters,
    defaults: createAssignmentFilters,
    snapshot: (form: ServingAssignmentFilters): ServingAssignmentFilters => ({
      ...form,
      query: form.query?.trim() ?? ""
    }),
    searchKeys: ["query"]
  });
  const availabilityFilterState = useAdminFilters({
    form: availabilityFilters,
    defaults: createAvailabilityFilters,
    snapshot: (form: ServingAvailabilityFilters) => ({ ...form })
  });
  const checkInFilterState = useAdminFilters({
    form: checkInFilters,
    defaults: createCheckInFilters,
    snapshot: (form: ServingCheckInFilters) => ({ ...form })
  });
  const appliedAssignmentFilters = assignmentFilterState.applied;
  const appliedAvailabilityFilters = availabilityFilterState.applied;
  const appliedCheckInFilters = checkInFilterState.applied;

  const membersQuery = useQuery({
    queryKey: ["serving-members"],
    queryFn: () => listServingMembers({ limit: 200 })
  });
  const teamsQuery = useQuery({
    queryKey: ["serving-teams"],
    queryFn: () => listServingTeams({ limit: 200 })
  });
  const rolesQuery = useQuery({
    queryKey: ["serving-roles"],
    queryFn: () => listServingRoles({ limit: 200 })
  });
  const assignmentDirectoryQuery = useQuery({
    queryKey: ["serving-assignments", "directory"],
    queryFn: () => listServingAssignments({ limit: 500 })
  });
  const assignmentsQuery = useQuery({
    queryKey: computed(() => [
      "serving-assignments",
      "workspace",
      appliedAssignmentFilters.value
    ]),
    queryFn: ({ queryKey }) =>
      listServingAssignments({
        ...(queryKey[2] as ServingAssignmentFilters),
        limit: 100
      })
  });
  const availabilityQuery = useQuery({
    queryKey: computed(() => [
      "serving-availability",
      "workspace",
      appliedAvailabilityFilters.value
    ]),
    queryFn: ({ queryKey }) =>
      listServingAvailability({
        ...(queryKey[2] as ServingAvailabilityFilters),
        limit: 100
      })
  });
  const checkInDirectoryQuery = useQuery({
    queryKey: ["serving-check-ins", "directory"],
    queryFn: () => listServingCheckIns({ limit: 500 })
  });
  const checkInsQuery = useQuery({
    queryKey: computed(() => [
      "serving-check-ins",
      "workspace",
      appliedCheckInFilters.value
    ]),
    queryFn: ({ queryKey }) =>
      listServingCheckIns({
        ...(queryKey[2] as ServingCheckInFilters),
        limit: 100
      })
  });

  const members = computed(() => membersQuery.data.value ?? []);
  const activeMembers = computed(() =>
    members.value.filter((member) => member.status === "active")
  );
  const teams = computed(() => teamsQuery.data.value ?? []);
  const roles = computed(() => rolesQuery.data.value ?? []);
  const assignments = computed(() => assignmentsQuery.data.value ?? []);
  const assignmentDirectory = computed(
    () => assignmentDirectoryQuery.data.value ?? []
  );
  const availability = computed(() => availabilityQuery.data.value ?? []);
  const checkIns = computed(() => checkInsQuery.data.value ?? []);
  const checkInDirectory = computed(
    () => checkInDirectoryQuery.data.value ?? []
  );
  const selectedAssignmentRole = computed(() =>
    roles.value.find((role) => role.id === assignmentForm.roleId)
  );
  const selectedCheckIn = computed(() =>
    checkInDirectory.value.find(
      (record) => record.assignmentId === checkInForm.assignmentId
    )
  );

  function timeMessage(
    problem:
      | ServingTimeRangeProblems["startsAt"]
      | ServingTimeRangeProblems["endsAt"]
  ) {
    if (problem === "order") return t("End time must be after start time.");
    if (problem === "invalid") return t("A valid date and time is required.");
    return problem ? t("form.choose") : null;
  }
  const teamCheck = useFormCheck(() => ({
    name: teamForm.name.trim() ? null : t("form.required")
  }));
  const roleCheck = useFormCheck(() => ({
    teamId: roleForm.teamId ? null : t("form.choose"),
    name: roleForm.name.trim() ? null : t("form.required")
  }));
  const assignmentCheck = useFormCheck(() => {
    const time = servingTimeRangeProblems(
      assignmentForm.startsAt,
      assignmentForm.endsAt
    );
    const roleFitsTeam =
      !assignmentForm.teamId ||
      selectedAssignmentRole.value?.teamId === assignmentForm.teamId;
    return {
      teamId: assignmentForm.teamId ? null : t("form.choose"),
      roleId: assignmentForm.roleId && roleFitsTeam ? null : t("form.choose"),
      userId: assignmentForm.userId ? null : t("form.choose"),
      title: assignmentForm.title.trim() ? null : t("form.required"),
      startsAt: timeMessage(time.startsAt),
      endsAt: timeMessage(time.endsAt)
    };
  });
  const availabilityCheck = useFormCheck(() => {
    const time = servingTimeRangeProblems(
      availabilityForm.startsAt,
      availabilityForm.endsAt
    );
    return {
      userId: availabilityForm.userId ? null : t("form.choose"),
      startsAt: timeMessage(time.startsAt),
      endsAt: availabilityForm.endsAt
        ? timeMessage(time.endsAt)
        : t("form.choose")
    };
  });
  const checkInNeedsReason = computed(() =>
    servingCheckInRequiresReason(
      selectedCheckIn.value,
      checkInForm.status
    )
  );
  const checkInCheck = useFormCheck(() => ({
    assignmentId: checkInForm.assignmentId ? null : t("form.choose"),
    note:
      !checkInNeedsReason.value || checkInForm.note.trim()
        ? null
        : t("form.required")
  }));

  watch(
    () => assignmentForm.teamId,
    () => {
      if (selectedAssignmentRole.value?.teamId !== assignmentForm.teamId) {
        assignmentForm.roleId = "";
      }
    }
  );
  watch(
    [
      () => checkInForm.assignmentId,
      () => selectedCheckIn.value?.status
    ],
    () => {
      checkInForm.status = selectedCheckIn.value?.status ?? "checked_in";
      checkInForm.note = "";
      checkInCheck.reset();
    }
  );

  return {
    activeMembers,
    assignmentFilterState,
    availabilityFilterState,
    checkInFilterState,
    assignmentCheck,
    assignmentDirectory,
    assignmentDirectoryQuery,
    assignmentFilters,
    assignmentForm,
    assignments,
    assignmentsQuery,
    availability,
    availabilityFilters,
    availabilityForm,
    availabilityCheck,
    availabilityQuery,
    checkInCheck,
    checkInDirectoryQuery,
    checkInFilters,
    checkInForm,
    checkInNeedsReason,
    checkIns,
    checkInsQuery,
    members,
    membersQuery,
    roleCheck,
    roleForm,
    roles,
    rolesQuery,
    teamCheck,
    teamForm,
    teams,
    teamsQuery
  };
}
