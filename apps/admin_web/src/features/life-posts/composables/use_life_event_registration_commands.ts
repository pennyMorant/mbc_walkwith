import type {
  EventRegistrationStatus,
  LifePost
} from "@mbc/api-contracts";
import { useMutation } from "@tanstack/vue-query";
import { computed, type Ref } from "vue";

import { isApiRequestError } from "@/core/api/api_errors";
import {
  createEventCheckInCode,
  createEventRegistration,
  exportEventRegistrations,
  updateEventRegistration,
  updateEventRegistrationStatus
} from "@/core/api/life_posts";
import { renewRefusedSubmission } from "@/core/api/submission_id";
import { downloadTextFile } from "@/core/files/download_text_file";
import { useCommandFailure } from "@/core/ui/use_command_failure";
import { useDialogCommandError } from "@/core/ui/use_dialog_command_error";
import {
  buildRegistrationCreateIntent,
  buildRegistrationUpdateIntent,
  isRegistrationCommandCurrent,
  resetRegistrationCreateForm,
  type CheckInCodeDialog,
  type RegistrationCreateDialog,
  type RegistrationDialog,
  type RegistrationEditDialog
} from "../life_event_registration_workspace";

type Input = {
  selectedPost: Ref<LifePost | null>;
  canManage: Ref<boolean>;
  registrationEditDialog: RegistrationEditDialog;
  registrationCreateDialog: RegistrationCreateDialog;
  checkInCodeDialog: CheckInCodeDialog;
  t: (key: string) => string;
  showToast: (message: string, color?: string) => void;
  nullableTrimmed: (value: string) => string | null;
  workspaceSessionId: Ref<number>;
  refreshRegistrationData: (postId: string) => Promise<void>;
  /** Mark what the add or edit dialog is missing; false stops the command. */
  checkCreate: () => boolean;
  checkEdit: () => boolean;
};

type CommandContext = {
  postId: string;
  workspaceSessionId: number;
};

export function useLifeEventRegistrationCommands(input: Input) {
  // A command sent from an open dialog fails inside it; the card shows the
  // rest (export, status changes, the first check-in code).
  const commandErrors = useDialogCommandError<RegistrationDialog>({
    create: () => input.registrationCreateDialog.show,
    edit: () => input.registrationEditDialog.show,
    checkInCode: () => input.checkInCodeDialog.show
  });

  const reportFailure = useCommandFailure(input.t);

  const exportMutation = useMutation({
    onMutate: clearCommandError,
    mutationFn: (intent: CommandContext) =>
      exportEventRegistrations(intent.postId),
    onSuccess: (result, intent) => {
      downloadTextFile({
        content: result.csv,
        filename: result.filename,
        contentType: result.contentType
      });
      if (isCurrentIntent(intent)) {
        input.showToast(input.t("Event registrations exported."));
      }
    },
    onError: captureCommandError(null)
  });

  const createMutation = useMutation({
    onMutate: clearCommandError,
    mutationFn: (
      intent: CommandContext & ReturnType<typeof buildRegistrationCreateIntent>
    ) =>
      createEventRegistration(intent.postId, intent.payload),
    onSuccess: async (_registration, intent) => {
      if (isCurrentIntent(intent)) {
        if (createsRegistration(intent.payload.clientRequestId)) {
          input.registrationCreateDialog.show = false;
          resetRegistrationCreateForm(input.registrationCreateDialog);
        }
        input.showToast(input.t("Registration added."));
      }
      await input.refreshRegistrationData(intent.postId);
    },
    // The form keeps its submission id, so sending it again cannot add a
    // second registration. A refusal that says the list is out of date (the
    // event is full, or this id already added another registration) reloads
    // it behind the form; in the second case the form gets a new id.
    onError: async (error, intent) => {
      captureCommandError("create")(error, intent);
      renewRefusedSubmission(
        input.registrationCreateDialog,
        intent.payload.clientRequestId,
        error
      );
      if (isApiRequestError(error) && error.nextAction === "refresh") {
        await input.refreshRegistrationData(intent.postId);
      }
    }
  });

  const checkInCodeMutation = useMutation({
    onMutate: clearCommandError,
    mutationFn: (intent: CommandContext & { rotate: boolean }) =>
      createEventCheckInCode(intent.postId, { rotate: intent.rotate }),
    onSuccess: (code, intent) => {
      if (isCurrentIntent(intent)) {
        input.checkInCodeDialog.code = code;
        input.checkInCodeDialog.show = true;
        input.showToast(input.t("Check-in QR is ready."));
      }
    },
    // A rotation is sent from the open QR dialog; the first code from the card.
    onError: (error, intent) =>
      captureCommandError(intent.rotate ? "checkInCode" : null)(error, intent)
  });

  const updateStatusMutation = useMutation({
    onMutate: clearCommandError,
    mutationFn: (intent: CommandContext & {
      registrationId: string;
      status: EventRegistrationStatus;
    }) =>
      updateEventRegistrationStatus(
        intent.postId,
        intent.registrationId,
        intent.status
      ),
    onSuccess: async (_registration, intent) => {
      if (isCurrentIntent(intent)) {
        input.showToast(input.t("Registration status updated."));
      }
      await input.refreshRegistrationData(intent.postId);
    },
    onError: captureCommandError(null)
  });

  const updateMutation = useMutation({
    onMutate: clearCommandError,
    mutationFn: (
      intent: CommandContext & ReturnType<typeof buildRegistrationUpdateIntent>
    ) =>
      updateEventRegistration(
        intent.postId,
        intent.registrationId,
        intent.payload
      ),
    onSuccess: async (_registration, intent) => {
      if (editsRegistration(intent.registrationId)) {
        input.registrationEditDialog.show = false;
      }
      if (isCurrentIntent(intent)) {
        input.showToast(input.t("Registration updated."));
      }
      await input.refreshRegistrationData(intent.postId);
    },
    onError: captureCommandError("edit")
  });

  const commandPending = computed(() =>
    [
      exportMutation,
      createMutation,
      checkInCodeMutation,
      updateStatusMutation,
      updateMutation
    ].some((mutation) => mutation.isPending.value)
  );

  function exportRegistrations() {
    const post = currentManageablePost();
    if (!post || commandPending.value) return;
    exportMutation.mutate(commandContext(post.id));
  }

  function createRegistration() {
    const post = currentManageablePost();
    if (!post || commandPending.value || !input.checkCreate()) return;
    createMutation.mutate({
      ...buildRegistrationCreateIntent(
        post.id,
        input.registrationCreateDialog,
        input.nullableTrimmed
      ),
      workspaceSessionId: input.workspaceSessionId.value
    });
  }

  function createCheckInCode(rotate: boolean) {
    const post = currentManageablePost();
    if (!post || commandPending.value) return;
    checkInCodeMutation.mutate({ ...commandContext(post.id), rotate });
  }

  function updateRegistrationStatus(request: {
    registrationId: string;
    status: EventRegistrationStatus;
  }) {
    const post = currentManageablePost();
    if (!post || commandPending.value) return;
    updateStatusMutation.mutate({ ...commandContext(post.id), ...request });
  }

  function updateRegistration() {
    const post = currentManageablePost();
    if (!post || commandPending.value || !input.checkEdit()) return;
    updateMutation.mutate({
      ...buildRegistrationUpdateIntent(post.id, input.registrationEditDialog),
      workspaceSessionId: input.workspaceSessionId.value
    });
  }

  function reset() {
    commandErrors.clear();
  }

  function currentManageablePost() {
    return input.canManage.value ? input.selectedPost.value : null;
  }

  function isCurrentIntent(intent: CommandContext) {
    return isRegistrationCommandCurrent(
      intent,
      input.workspaceSessionId.value,
      input.selectedPost.value?.id ?? null
    );
  }

  /** Whether the open edit dialog holds this registration. */
  function editsRegistration(registrationId: string) {
    const dialog = input.registrationEditDialog;
    return dialog.show && dialog.registrationId === registrationId;
  }

  /** Whether the open add dialog is the one this submission was sent from. */
  function createsRegistration(clientRequestId: string) {
    return input.registrationCreateDialog.clientRequestId === clientRequestId;
  }

  function commandContext(postId: string): CommandContext {
    return { postId, workspaceSessionId: input.workspaceSessionId.value };
  }

  function clearCommandError(intent: CommandContext) {
    if (isCurrentIntent(intent)) commandErrors.clear();
  }

  function captureCommandError(dialog: RegistrationDialog | null) {
    return (error: unknown, intent: CommandContext) => {
      reportFailure(error, isCurrentIntent(intent), (message) =>
        commandErrors.capture(dialog, message)
      );
    };
  }

  return {
    commandErrorMessage: commandErrors.pageMessage,
    dialogErrorMessages: commandErrors.dialogMessages,
    commandPending,
    exportPending: computed(() => exportMutation.isPending.value),
    createPending: computed(() => createMutation.isPending.value),
    checkInCodePending: computed(() => checkInCodeMutation.isPending.value),
    updateStatusPending: computed(() => updateStatusMutation.isPending.value),
    updatePending: computed(() => updateMutation.isPending.value),
    exportRegistrations,
    createRegistration,
    createCheckInCode,
    updateRegistrationStatus,
    updateRegistration,
    reset
  };
}
