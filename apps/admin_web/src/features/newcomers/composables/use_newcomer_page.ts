import type {
  NewcomerConversionStatus,
  NewcomerFollowUpCreateRequest,
  NewcomerFollowUpStatus,
  NewcomerProfile,
  NewcomerStatus,
  NewcomerUpdateRequest
} from "@mbc/api-contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref } from "vue";

import { requireSelected } from "@/core/actions/action_guard";
import { formatApiErrorMessage } from "@/core/api/api_errors";
import {
  createNewcomerFollowUp,
  getNewcomer,
  listNewcomerFollowUps,
  updateNewcomer
} from "@/core/api/newcomers";
import { renewRefusedSubmission } from "@/core/api/submission_id";
import { useAdminAuthStore } from "@/core/auth/auth_store";
import { useI18n } from "@/core/i18n/i18n";
import { useAdminToast } from "@/core/ui/use_admin_toast";
import { useCommandFailure } from "@/core/ui/use_command_failure";
import { useDrawerDirtyGuard } from "@/core/ui/use_drawer_dirty_guard";
import { useFormCheck } from "@/core/ui/use_form_check";
import {
  dateTimeInputToIso,
  isoToDateTimeInput
} from "../newcomer_presenters";
import {
  newcomerFollowUpHasRequiredSchedule,
  newcomerResultTargetsSelection
} from "../newcomer_workspace_models";
import { useNewcomerListQuery } from "./use_newcomer_list_query";

export function useNewcomerPage() {
  const queryClient = useQueryClient();
  const authStore = useAdminAuthStore();
  const { t } = useI18n();
  const toast = useAdminToast();

  const selectedNewcomer = ref<NewcomerProfile | null>(null);
  const mutationErrorMessage = ref("");
  const reportFailure = useCommandFailure(t);
  const form = reactive({
    status: "new" as NewcomerStatus,
    assigneeName: "",
    preferredLanguage: "",
    interest: "",
    nextFollowUpAt: "",
    conversionStatus: "none" as NewcomerConversionStatus,
    linkedMemberUserId: ""
  });
  const followUpForm = reactive({
    // Names one follow-up submission: it stays while the admin retries a
    // failed or unanswered save, and an emptied form has a new one.
    clientRequestId: crypto.randomUUID() as string,
    note: "",
    status: "completed" as NewcomerFollowUpStatus,
    plannedAt: ""
  });

  const listQuery = useNewcomerListQuery(queryClient);
  const {
    filterState,
    filters,
    newcomers,
    newcomersQuery,
    pages,
    refreshList
  } = listQuery;
  const followUpsQuery = useQuery({
    queryKey: computed(() => [
      "newcomer-follow-ups",
      selectedNewcomer.value?.id
    ]),
    queryFn: ({ queryKey }) => listNewcomerFollowUps(queryKey[1] as string),
    enabled: computed(() => Boolean(selectedNewcomer.value))
  });

  const updateMutation = useMutation({
    onMutate: () => {
      clearMutationError();
      return {
        newcomerId: selectedNewcomer.value?.id ?? null,
        sent: editor.values("profile")
      };
    },
    mutationFn: () => {
      const newcomer = requireSelected(
        selectedNewcomer.value,
        t("No newcomer selected.")
      );
      if (!canSave.value) {
        throw new Error(t("Newcomer manage access required"));
      }
      return updateNewcomer(newcomer.id, buildNewcomerPayload());
    },
    onSuccess: async (newcomer, _variables, context) => {
      // Its drawer may have been closed and opened again while the save ran
      // or the list reloaded.
      const showSaved = () => {
        if (selectedNewcomer.value?.id !== newcomer.id) return;
        selectedNewcomer.value = newcomer;
        editor.refill("profile", () => fillProfileForm(newcomer), context.sent);
      };
      showSaved();
      await queryClient.invalidateQueries({ queryKey: ["newcomers"] });
      showSaved();
      toast.success(t("action.saved"));
    },
    onError: (error, _variables, context) =>
      captureMutationError(error, context?.newcomerId)
  });

  const followUpMutation = useMutation({
    onMutate: () => {
      clearMutationError();
      return {
        newcomerId: selectedNewcomer.value?.id ?? null,
        clientRequestId: followUpForm.clientRequestId
      };
    },
    mutationFn: () => {
      const newcomer = requireSelected(
        selectedNewcomer.value,
        t("No newcomer selected.")
      );
      if (!canManage.value) {
        throw new Error(t("Newcomer manage access required"));
      }
      return createNewcomerFollowUp(newcomer.id, buildFollowUpPayload());
    },
    onSuccess: async (followUp, _variables, context) => {
      toast.success(t("action.saved"));
      const isSelected = () =>
        context?.newcomerId === followUp.newcomerId &&
        newcomerResultTargetsSelection(
          selectedNewcomer.value?.id ?? null,
          followUp.newcomerId
        );
      // The follow-up exists now, whatever the refreshes below do: an emptied
      // form cannot add it a second time.
      if (isSelected()) resetFollowUpForm();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["newcomers"] }),
        queryClient.invalidateQueries({ queryKey: ["newcomer-follow-ups"] })
      ]);
      // It can move the newcomer's status on. When this read fails the lists
      // above report it; the follow-up itself did not fail.
      const refreshed = await getNewcomer(followUp.newcomerId).catch(() => null);
      if (refreshed && isSelected()) {
        selectedNewcomer.value = refreshed;
        editor.refill("profile", () => fillProfileForm(refreshed));
      }
    },
    // The form keeps its submission id, so adding again cannot add a second
    // follow-up. When that id already added another one, the list reloads and
    // the form keeps what was typed under a new id.
    onError: (error, _variables, context) => {
      if (
        context &&
        renewRefusedSubmission(followUpForm, context.clientRequestId, error)
      ) {
        void queryClient.invalidateQueries({ queryKey: ["newcomer-follow-ups"] });
      }
      captureMutationError(error, context?.newcomerId);
    }
  });

  const followUps = computed(() => followUpsQuery.data.value ?? []);
  const canManage = computed(() => authStore.can("newcomers:manage"));
  // The linked member is picked by name, which needs the members list.
  const canPickMember = computed(() => authStore.can("users:read"));
  const drawer = computed({
    get: () => Boolean(selectedNewcomer.value),
    set: (value: boolean) => {
      if (!value) {
        clearMutationError();
        selectedNewcomer.value = null;
      }
    }
  });
  const editor = useDrawerDirtyGuard({
    drawer,
    forms: { profile: () => form, followUp: () => followUpForm }
  });
  const canSave = computed(
    () => Boolean(selectedNewcomer.value && canManage.value)
  );
  // A follow-up that is not yet completed needs its planned time.
  const followUpCheck = useFormCheck(() => ({
    note: followUpForm.note.trim() ? null : t("form.required"),
    plannedAt: newcomerFollowUpHasRequiredSchedule(
      followUpForm.status,
      dateTimeInputToIso(followUpForm.plannedAt)
    )
      ? null
      : t("form.required")
  }));
  const listErrorMessage = computed(() =>
    listQuery.initialError.value
      ? formatApiErrorMessage(listQuery.initialError.value, t)
      : ""
  );
  const listRefreshErrorMessage = computed(() =>
    listQuery.refreshError.value
      ? formatApiErrorMessage(listQuery.refreshError.value, t, t("newcomers.refreshFailed"))
      : ""
  );
  const followUpsInitialErrorMessage = computed(() =>
    followUpsQuery.data.value === undefined && followUpsQuery.error.value
      ? formatApiErrorMessage(followUpsQuery.error.value, t)
      : ""
  );
  const followUpsRefreshErrorMessage = computed(() =>
    followUpsQuery.data.value !== undefined && followUpsQuery.error.value
      ? formatApiErrorMessage(followUpsQuery.error.value, t)
      : ""
  );

  function fillProfileForm(newcomer: NewcomerProfile) {
    form.status = newcomer.status;
    form.assigneeName = newcomer.assigneeName;
    form.preferredLanguage = newcomer.preferredLanguage;
    form.interest = newcomer.interest;
    form.nextFollowUpAt = isoToDateTimeInput(newcomer.nextFollowUpAt);
    form.conversionStatus = newcomer.conversionStatus;
    form.linkedMemberUserId = newcomer.linkedMemberUserId ?? "";
  }

  function openNewcomer(newcomer: NewcomerProfile) {
    clearMutationError();
    resetFollowUpForm();
    selectedNewcomer.value = newcomer;
    fillProfileForm(newcomer);
    editor.markClean("profile");
  }

  function buildNewcomerPayload(): NewcomerUpdateRequest {
    return {
      status: form.status,
      assigneeName: form.assigneeName.trim(),
      preferredLanguage: form.preferredLanguage.trim(),
      interest: form.interest.trim(),
      nextFollowUpAt: dateTimeInputToIso(form.nextFollowUpAt),
      conversionStatus: form.conversionStatus,
      linkedMemberUserId: form.linkedMemberUserId.trim() || null
    };
  }

  function buildFollowUpPayload(): NewcomerFollowUpCreateRequest {
    return {
      clientRequestId: followUpForm.clientRequestId,
      note: followUpForm.note.trim(),
      status: followUpForm.status,
      plannedAt: dateTimeInputToIso(followUpForm.plannedAt)
    };
  }

  function saveNewcomer() {
    if (canSave.value && !updateMutation.isPending.value) {
      updateMutation.mutate();
    }
  }

  function addFollowUp() {
    if (
      !selectedNewcomer.value ||
      !canManage.value ||
      followUpMutation.isPending.value ||
      !followUpCheck.check()
    ) {
      return;
    }
    followUpMutation.mutate();
  }

  function resetFollowUpForm() {
    followUpForm.clientRequestId = crypto.randomUUID();
    followUpForm.note = "";
    followUpForm.status = "completed";
    followUpForm.plannedAt = "";
    followUpCheck.reset();
    editor.markClean("followUp");
  }

  function clearMutationError() {
    mutationErrorMessage.value = "";
  }

  function captureMutationError(
    error: unknown,
    newcomerId: string | null | undefined
  ) {
    reportFailure(
      error,
      Boolean(newcomerId) && newcomerId === selectedNewcomer.value?.id,
      (message) => (mutationErrorMessage.value = message)
    );
  }

  return {
    addFollowUp,
    canManage,
    canPickMember,
    canSave,
    drawer: editor.drawer,
    editor,
    filterState,
    filters,
    followUpErrors: followUpCheck.errors,
    followUpForm,
    followUpMutation,
    followUps,
    followUpsInitialErrorMessage,
    followUpsQuery,
    followUpsRefreshErrorMessage,
    form,
    newcomers,
    newcomersQuery,
    pages,
    listErrorMessage,
    listRefreshErrorMessage,
    mutationErrorMessage,
    openNewcomer,
    refreshList,
    saveNewcomer,
    selectedNewcomer,
    updateMutation
  };
}
