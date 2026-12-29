import type {
  EventCheckInCode,
  EventRegistrationStatus
} from "@mbc/api-contracts";
import { reactive } from "vue";

import type { FormErrors } from "@/core/ui/use_form_check";

export type RegistrationFilters = {
  status: EventRegistrationStatus | "";
  query: string;
};

export function createRegistrationFilters(): RegistrationFilters {
  return { status: "", query: "" };
}

export function registrationFilterSnapshot(
  filters: RegistrationFilters
): RegistrationFilters {
  return { status: filters.status, query: filters.query.trim() };
}

export type RegistrationEditDialog = {
  show: boolean;
  registrationId: string;
  attendeeName: string;
  partySize: number;
  note: string;
};

/**
 * The offline registration form. `clientRequestId` names one submission: it
 * stays while the admin retries a failed or unanswered submission, so the
 * backend returns the registration a lost answer already created, and a new
 * one comes with every reset (after success, or when the form opens again)
 * and when the backend refuses the id as already used for another one.
 */
export type RegistrationCreateDialog = {
  show: boolean;
  clientRequestId: string;
  attendeeName: string;
  attendeeEmail: string;
  partySize: number;
  note: string;
};

export type CheckInCodeDialog = {
  show: boolean;
  code: EventCheckInCode | null;
};

/** The registration dialogs that send commands and show their errors. */
export type RegistrationDialog = "create" | "edit" | "checkInCode";

/** What the add and edit dialogs show under their fields after a press. */
export type RegistrationFormErrors = {
  create: FormErrors<"attendeeName" | "attendeeEmail" | "partySize">;
  edit: FormErrors<"partySize">;
};

/** A party is a whole number of people, from one to the event's maximum. */
export function isRegistrationPartySizeValid(
  partySize: number,
  maxPartySize: number
) {
  return (
    Number.isInteger(partySize) &&
    partySize >= 1 &&
    partySize <= maxPartySize
  );
}

/** An offline registration may leave the email out; one given is an address. */
export function isRegistrationEmailValid(email: string) {
  const value = email.trim();
  return !value || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export type RegistrationCreateIntent = {
  postId: string;
  payload: {
    clientRequestId: string;
    attendeeName: string;
    attendeeEmail: string | null;
    partySize: number;
    note: string;
  };
};

export type RegistrationCommandContext = {
  postId: string;
  workspaceSessionId: number;
};

export type RegistrationUpdateIntent = {
  postId: string;
  registrationId: string;
  payload: {
    partySize: number;
    note: string;
  };
};

export function createLifeEventRegistrationWorkspace() {
  const registrationFilters = reactive<RegistrationFilters>(
    createRegistrationFilters()
  );
  const registrationEditDialog = reactive<RegistrationEditDialog>({
    show: false,
    registrationId: "",
    attendeeName: "",
    partySize: 1,
    note: ""
  });
  const registrationCreateDialog = reactive<RegistrationCreateDialog>({
    show: false,
    clientRequestId: crypto.randomUUID(),
    attendeeName: "",
    attendeeEmail: "",
    partySize: 1,
    note: ""
  });
  const checkInCodeDialog = reactive<CheckInCodeDialog>({
    show: false,
    code: null
  });
  return {
    registrationFilters,
    registrationEditDialog,
    registrationCreateDialog,
    checkInCodeDialog
  };
}

/** Empties the form for a new submission, which gets a new id. */
export function resetRegistrationCreateForm(
  dialog: RegistrationCreateDialog
) {
  dialog.clientRequestId = crypto.randomUUID();
  dialog.attendeeName = "";
  dialog.attendeeEmail = "";
  dialog.partySize = 1;
  dialog.note = "";
}

export function buildRegistrationCreateIntent(
  postId: string,
  dialog: RegistrationCreateDialog,
  nullableTrimmed: (value: string) => string | null
): RegistrationCreateIntent {
  return {
    postId,
    payload: {
      clientRequestId: dialog.clientRequestId,
      attendeeName: dialog.attendeeName.trim(),
      attendeeEmail: nullableTrimmed(dialog.attendeeEmail),
      partySize: dialog.partySize,
      note: dialog.note.trim()
    }
  };
}

export function buildRegistrationUpdateIntent(
  postId: string,
  dialog: RegistrationEditDialog
): RegistrationUpdateIntent {
  return {
    postId,
    registrationId: dialog.registrationId,
    payload: {
      partySize: dialog.partySize,
      note: dialog.note.trim()
    }
  };
}

export function isRegistrationCommandCurrent(
  intent: RegistrationCommandContext,
  workspaceSessionId: number,
  postId: string | null
) {
  return (
    intent.workspaceSessionId === workspaceSessionId &&
    intent.postId === postId
  );
}
