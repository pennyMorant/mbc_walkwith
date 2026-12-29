import type {
  AdminPrayerRequest,
  AdminPrayerRequestApproveRequest,
  AdminPrayerRequestUpdateRequest
} from "@mbc/api-contracts";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref, watch } from "vue";

import { requireSelected } from "@/core/actions/action_guard";
import { formatApiErrorMessage } from "@/core/api/api_errors";
import {
  approvePrayerRequest,
  archivePrayerRequest,
  deletePrayerRequest,
  hidePrayerRequest,
  updatePrayerRequest
} from "@/core/api/prayer_requests";
import { useAdminAuthStore } from "@/core/auth/auth_store";
import { useI18n } from "@/core/i18n/i18n";
import { useGroupNameOptions } from "@/core/query/use_admin_name_options";
import { useCommandFailure } from "@/core/ui/use_command_failure";
import { useDrawerDirtyGuard } from "@/core/ui/use_drawer_dirty_guard";
import { useFormCheck } from "@/core/ui/use_form_check";
import {
  createPrayerModerationForm,
  fillPrayerModerationForm,
  prayerApprovalPayload,
  prayerCommandTargetsSelection,
  prayerModerationPayload
} from "../prayer_workspace_models";
import { usePrayerListQuery } from "./use_prayer_list_query";

type PrayerUpdateIntent = {
  requestId: string;
  payload: AdminPrayerRequestUpdateRequest;
};

type PrayerApproveIntent = {
  requestId: string;
  payload: AdminPrayerRequestApproveRequest;
};

type PrayerNoteIntent = { requestId: string; moderationNote: string };
type PrayerRequestIntent = { requestId: string };

export function usePrayerPage() {
  const queryClient = useQueryClient();
  const authStore = useAdminAuthStore();
  const { t } = useI18n();
  const selectedRequest = ref<AdminPrayerRequest | null>(null);
  const drawer = ref(false);
  const successMessage = ref("");
  const mutationErrorMessage = ref("");
  const reportFailure = useCommandFailure(t);
  const successVisible = computed({
    get: () => successMessage.value.length > 0,
    set: (visible: boolean) => {
      if (!visible) successMessage.value = "";
    }
  });
  const form = reactive(createPrayerModerationForm());
  const editor = useDrawerDirtyGuard({
    drawer,
    forms: { moderation: () => form }
  });
  const listQuery = usePrayerListQuery(queryClient);
  const { filterState, filters, pages, refreshList, requests, requestsQuery } =
    listQuery;
  const canReadGroups = computed(() => authStore.can("groups:read"));
  const { options: groupOptions } = useGroupNameOptions(canReadGroups);
  const canModerate = computed(() => authStore.can("prayer:moderate"));
  // Sharing a request with a group needs the group.
  const moderationCheck = useFormCheck(() => ({
    groupId:
      form.visibility !== "group" || form.groupId.trim()
        ? null
        : t("form.choose")
  }));
  const commandPending = computed(
    () =>
      updateMutation.isPending.value ||
      approveMutation.isPending.value ||
      hideMutation.isPending.value ||
      archiveMutation.isPending.value ||
      deleteMutation.isPending.value
  );
  const listErrorMessage = computed(() =>
    listQuery.initialError.value
      ? formatApiErrorMessage(listQuery.initialError.value, t)
      : ""
  );
  const listRefreshErrorMessage = computed(() =>
    listQuery.refreshError.value
      ? formatApiErrorMessage(listQuery.refreshError.value, t, t("prayer.refreshFailed"))
      : ""
  );

  function selectedOrThrow() {
    if (!canModerate.value) {
      throw new Error(t("Prayer moderate access required"));
    }
    return requireSelected(
      selectedRequest.value,
      t("No prayer request selected.")
    );
  }
  async function completeCommand(
    request: AdminPrayerRequest,
    commandRequestId: string,
    message: string,
    savedForm: boolean
  ) {
    // The fields are disabled while a command runs, so after a save the form
    // has no later edits; its drawer may have been closed and opened again.
    const show = () => {
      if (
        !prayerCommandTargetsSelection(
          selectedRequest.value?.id ?? null,
          drawer.value,
          commandRequestId
        )
      ) {
        return;
      }
      selectedRequest.value = request;
      const fill = () => fillPrayerModerationForm(form, request);
      if (savedForm) {
        fill();
        editor.markClean();
      } else {
        editor.refill("moderation", fill);
      }
    };
    show();
    successMessage.value = message;
    await queryClient.invalidateQueries({ queryKey: ["prayer-requests"] });
    show();
  }

  const updateMutation = useMutation({
    onMutate: () => clearMutationError(),
    mutationFn: (intent: PrayerUpdateIntent) =>
      updatePrayerRequest(intent.requestId, intent.payload),
    onSuccess: (request, intent) =>
      completeCommand(
        request,
        intent.requestId,
        t("Prayer moderation saved."),
        true
      ),
    onError: (error, intent) => captureMutationError(error, intent.requestId)
  });
  const approveMutation = useMutation({
    onMutate: () => clearMutationError(),
    mutationFn: (intent: PrayerApproveIntent) =>
      approvePrayerRequest(intent.requestId, intent.payload),
    onSuccess: (request, intent) =>
      completeCommand(request, intent.requestId, t("Prayer approved."), true),
    onError: (error, intent) => captureMutationError(error, intent.requestId)
  });
  const hideMutation = useMutation({
    onMutate: () => clearMutationError(),
    mutationFn: (intent: PrayerNoteIntent) =>
      hidePrayerRequest(intent.requestId, intent.moderationNote),
    onSuccess: (request, intent) =>
      completeCommand(request, intent.requestId, t("Prayer hidden."), false),
    onError: (error, intent) => captureMutationError(error, intent.requestId)
  });
  const archiveMutation = useMutation({
    onMutate: () => clearMutationError(),
    mutationFn: (intent: PrayerRequestIntent) =>
      archivePrayerRequest(intent.requestId),
    onSuccess: (request, intent) =>
      completeCommand(request, intent.requestId, t("Prayer archived."), false),
    onError: (error, intent) => captureMutationError(error, intent.requestId)
  });
  const deleteMutation = useMutation({
    onMutate: () => clearMutationError(),
    mutationFn: (intent: PrayerRequestIntent) =>
      deletePrayerRequest(intent.requestId),
    onSuccess: async (_result, intent) => {
      if (
        prayerCommandTargetsSelection(
          selectedRequest.value?.id ?? null,
          drawer.value,
          intent.requestId
        )
      ) {
        selectedRequest.value = null;
        drawer.value = false;
      }
      successMessage.value = t("Prayer deleted.");
      await queryClient.invalidateQueries({ queryKey: ["prayer-requests"] });
    },
    onError: (error, intent) => captureMutationError(error, intent.requestId)
  });

  function openRequest(request: AdminPrayerRequest) {
    clearMutationError();
    selectedRequest.value = request;
    fillPrayerModerationForm(form, request);
    editor.markClean();
    moderationCheck.reset();
    drawer.value = true;
  }
  function save() {
    if (!canSendModeration() || !moderationCheck.check()) return;
    const request = selectedOrThrow();
    updateMutation.mutate({
      requestId: request.id,
      payload: prayerModerationPayload(form)
    });
  }

  function approve() {
    if (!canSendModeration() || !moderationCheck.check()) return;
    const request = selectedOrThrow();
    approveMutation.mutate({
      requestId: request.id,
      payload: prayerApprovalPayload(form)
    });
  }

  function hide() {
    if (!canModerate.value || commandPending.value) return;
    const request = selectedOrThrow();
    hideMutation.mutate({
      requestId: request.id,
      moderationNote: form.moderationNote.trim()
    });
  }

  function archive() {
    if (!canModerate.value || commandPending.value) return;
    archiveMutation.mutate({ requestId: selectedOrThrow().id });
  }

  function deleteSelected() {
    if (!canModerate.value || commandPending.value) return;
    deleteMutation.mutate({ requestId: selectedOrThrow().id });
  }

  function canSendModeration() {
    return (
      canModerate.value &&
      Boolean(selectedRequest.value) &&
      !commandPending.value
    );
  }

  function clearMutationError() {
    mutationErrorMessage.value = "";
  }

  function captureMutationError(error: unknown, commandRequestId: string) {
    reportFailure(
      error,
      prayerCommandTargetsSelection(
        selectedRequest.value?.id ?? null,
        drawer.value,
        commandRequestId
      ),
      (message) => (mutationErrorMessage.value = message)
    );
  }

  watch(drawer, (open) => {
    if (!open) clearMutationError();
  });

  return {
    approve,
    approveMutation,
    archive,
    archiveMutation,
    canModerate,
    canReadGroups,
    commandPending,
    deleteMutation,
    deleteSelected,
    drawer: editor.drawer,
    editor,
    filterState,
    filters,
    form,
    groupOptions,
    hide,
    hideMutation,
    listErrorMessage,
    listRefreshErrorMessage,
    moderationErrors: moderationCheck.errors,
    mutationErrorMessage,
    openRequest,
    requests,
    requestsQuery,
    pages,
    refreshList,
    save,
    selectedRequest,
    successMessage,
    successVisible,
    t,
    updateMutation
  };
}
