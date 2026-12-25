import type {
  ServingAdminAssignmentCreateRequest,
  ServingAdminAvailabilityCreateRequest,
  ServingAssignmentStatus,
  ServingAvailabilityStatus,
  ServingCheckInStatus,
  ServingRoleCreateRequest,
  ServingTeamCreateRequest
} from "@mbc/api-contracts";

// clientRequestId names one create submission: it stays while the admin
// retries a failed or unanswered save, and a reset form has a new one.
export type ServingTeamForm = ServingTeamCreateRequest;
export type ServingRoleForm = ServingRoleCreateRequest;

export type ServingAssignmentForm = Omit<
  ServingAdminAssignmentCreateRequest,
  "startsAt" | "endsAt"
> & {
  startsAt: string;
  endsAt: string;
};

export type ServingAvailabilityForm = Omit<
  ServingAdminAvailabilityCreateRequest,
  "startsAt" | "endsAt"
> & {
  startsAt: string;
  endsAt: string;
};

export type ServingCheckInForm = {
  assignmentId: string;
  status: ServingCheckInStatus;
  note: string;
};

export type ServingCheckInIntent = ServingCheckInForm;

export function createTeamForm(): ServingTeamForm {
  return {
    clientRequestId: crypto.randomUUID(),
    name: "",
    description: "",
    status: "active"
  };
}

export function createRoleForm(): ServingRoleForm {
  return {
    clientRequestId: crypto.randomUUID(),
    teamId: "",
    name: "",
    description: "",
    status: "active"
  };
}

export function createAssignmentForm(): ServingAssignmentForm {
  return {
    clientRequestId: crypto.randomUUID(),
    teamId: "",
    roleId: "",
    userId: "",
    title: "",
    startsAt: "",
    endsAt: "",
    location: "",
    status: "scheduled" as ServingAssignmentStatus,
    note: ""
  };
}

export function createAvailabilityForm(): ServingAvailabilityForm {
  return {
    clientRequestId: crypto.randomUUID(),
    userId: "",
    startsAt: "",
    endsAt: "",
    status: "available" as ServingAvailabilityStatus,
    note: ""
  };
}

export function createCheckInForm(): ServingCheckInForm {
  return { assignmentId: "", status: "checked_in", note: "" };
}

export function teamPayload(form: ServingTeamForm): ServingTeamCreateRequest {
  return {
    clientRequestId: form.clientRequestId,
    name: form.name.trim(),
    description: form.description.trim(),
    status: form.status
  };
}

export function rolePayload(form: ServingRoleForm): ServingRoleCreateRequest {
  return {
    clientRequestId: form.clientRequestId,
    teamId: form.teamId,
    name: form.name.trim(),
    description: form.description.trim(),
    status: form.status
  };
}

export function checkInPayload(form: ServingCheckInForm): ServingCheckInIntent {
  return {
    assignmentId: form.assignmentId,
    status: form.status,
    note: form.note.trim()
  };
}

export function sameServingPayload(left: object | null, right: object | null) {
  return (
    left !== null &&
    right !== null &&
    JSON.stringify(left) === JSON.stringify(right)
  );
}

export function dateTimeInputToIso(value: string): string | null {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export type ServingTimeRangeProblems = {
  startsAt: "missing" | "invalid" | null;
  endsAt: "invalid" | "order" | null;
};

/**
 * What is wrong with a time range, by field: a start that is empty or
 * unreadable, an end that is unreadable or not after the start. An empty end
 * is fine here; a form that needs one says so itself.
 */
export function servingTimeRangeProblems(
  startsAt: string,
  endsAt: string
): ServingTimeRangeProblems {
  const start = dateTimeInputToIso(startsAt);
  const end = endsAt ? dateTimeInputToIso(endsAt) : null;
  let endProblem: ServingTimeRangeProblems["endsAt"] = null;
  if (endsAt && !end) {
    endProblem = "invalid";
  } else if (
    start &&
    end &&
    new Date(end).getTime() <= new Date(start).getTime()
  ) {
    endProblem = "order";
  }
  const startProblem = !startsAt ? "missing" : start ? null : "invalid";
  return { startsAt: startProblem, endsAt: endProblem };
}

export function assignmentPayload(
  form: ServingAssignmentForm
): ServingAdminAssignmentCreateRequest | null {
  const startsAt = dateTimeInputToIso(form.startsAt);
  const endsAt = form.endsAt ? dateTimeInputToIso(form.endsAt) : null;
  if (!startsAt || (form.endsAt && !endsAt)) {
    return null;
  }
  return {
    clientRequestId: form.clientRequestId,
    teamId: form.teamId,
    roleId: form.roleId,
    userId: form.userId,
    title: form.title.trim(),
    startsAt,
    endsAt,
    location: form.location.trim(),
    status: form.status,
    note: form.note.trim()
  };
}

export function availabilityPayload(
  form: ServingAvailabilityForm
): ServingAdminAvailabilityCreateRequest | null {
  const startsAt = dateTimeInputToIso(form.startsAt);
  const endsAt = dateTimeInputToIso(form.endsAt);
  if (!startsAt || !endsAt) {
    return null;
  }
  return {
    clientRequestId: form.clientRequestId,
    userId: form.userId,
    startsAt,
    endsAt,
    status: form.status,
    note: form.note.trim()
  };
}
