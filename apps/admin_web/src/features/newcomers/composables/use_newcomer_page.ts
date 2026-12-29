import type { NewcomerProfile, NewcomerUpdateRequest } from "@mbc/api-contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref } from "vue";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import {
  createNewcomerFollowUp,
  getNewcomer,
  listNewcomerFollowUps,
  updateNewcomer
} from "@/core/api/newcomers";
import { renewRefusedSubmission } from "@/core/api/submission_id";
import { useAdminAuthStore } from "@/core/auth/auth_store";
import {
  changedFields,
  createContactNoteForm,
  saveContact,
  type ContactNoteForm
} from "@/core/contact/contact_record";
import { useI18n } from "@/core/i18n/i18n";
import { useAdminToast } from "@/core/ui/use_admin_toast";
import { useCommandFailure } from "@/core/ui/use_command_failure";
import {
  useDrawerDirtyGuard,
  type SentFormValues
} from "@/core/ui/use_drawer_dirty_guard";
import { newcomerForm, newcomerPayload } from "../newcomer_workspace_models";
import { useNewcomerListQuery } from "./use_newcomer_list_query";

type SaveIntent = {
  newcomerId: string;
  note: ContactNoteForm | null;
  changes: NewcomerUpdateRequest | null;
  sent: SentFormValues;
};

export function useNewcomerPage() {
  const queryClient = useQueryClient();
  const authStore = useAdminAuthStore();
  const { t } = useI18n();
  const toast = useAdminToast();

  const selectedNewcomer = ref<NewcomerProfile | null>(null);
  const mutationErrorMessage = ref("");
  const reportFailure = useCommandFailure(t);
  const form = reactive(newcomerForm());
  const contactForm = reactive(createContactNoteForm());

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

  const saveMutation = useMutation({
    onMutate: () => {
      mutationErrorMessage.value = "";
    },
    mutationFn: ({ newcomerId, note, changes }: SaveIntent) =>
      saveContact({
        addNote: note && (() => createNewcomerFollowUp(newcomerId, note)),
        onNoteAdded: () => {
          // Unless another newcomer's note is being written by now.
          if (contactForm.clientRequestId === note?.clientRequestId) {
            resetContactForm();
          }
          void queryClient.invalidateQueries({ queryKey: ["newcomer-follow-ups"] });
        },
        update: changes && (() => updateNewcomer(newcomerId, changes)),
        read: () => getNewcomer(newcomerId)
      }),
    onSuccess: async (saved, { newcomerId, sent }) => {
      // The drawer may have been closed and opened again while the save ran
      // or the list reloaded.
      const showSaved = (newcomer: NewcomerProfile | null | undefined) => {
        if (!newcomer || selectedNewcomer.value?.id !== newcomer.id) return;
        selectedNewcomer.value = newcomer;
        editor.refill("profile", () => fillForm(newcomer), sent);
      };
      toast.success(t("action.saved"));
      showSaved(saved);
      await queryClient.invalidateQueries({ queryKey: ["newcomers"] });
      // When it could not be read back, the reloaded list may still hold them.
      showSaved(saved ?? newcomers.value.find(({ id }) => id === newcomerId));
    },
    // The note keeps its submission id, so saving again cannot add it twice.
    // When that id already added another one, the history reloads and the
    // form keeps what was typed under a new id.
    onError: (error, { newcomerId, note }) => {
      if (note && renewRefusedSubmission(contactForm, note.clientRequestId, error)) {
        void queryClient.invalidateQueries({ queryKey: ["newcomer-follow-ups"] });
      }
      reportFailure(
        error,
        newcomerId === selectedNewcomer.value?.id,
        (message) => (mutationErrorMessage.value = message)
      );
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
        mutationErrorMessage.value = "";
        selectedNewcomer.value = null;
      }
    }
  });
  const editor = useDrawerDirtyGuard({
    drawer,
    forms: { profile: () => form, contact: () => contactForm }
  });
  const canSave = computed(
    () =>
      Boolean(selectedNewcomer.value && canManage.value) &&
      editor.isDirty.value &&
      !saveMutation.isPending.value
  );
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

  function fillForm(newcomer: NewcomerProfile) {
    Object.assign(form, newcomerForm(newcomer));
  }

  function openNewcomer(newcomer: NewcomerProfile) {
    mutationErrorMessage.value = "";
    resetContactForm();
    selectedNewcomer.value = newcomer;
    fillForm(newcomer);
    editor.markClean("profile");
  }

  function saveNewcomer() {
    const newcomer = selectedNewcomer.value;
    if (!newcomer || !canSave.value) return;
    const note = contactForm.note.trim();
    const changes = changedFields(
      newcomerPayload(form),
      newcomerPayload(newcomerForm(newcomer))
    );
    if (!note && !changes) return;
    saveMutation.mutate({
      newcomerId: newcomer.id,
      note: note
        ? { clientRequestId: contactForm.clientRequestId, note }
        : null,
      changes,
      sent: editor.values("profile")
    });
  }

  function resetContactForm() {
    Object.assign(contactForm, createContactNoteForm());
    editor.markClean("contact");
  }

  return {
    canManage,
    canPickMember,
    canSave,
    contactForm,
    drawer: editor.drawer,
    editor,
    filterState,
    filters,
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
    saveMutation,
    saveNewcomer,
    selectedNewcomer
  };
}
