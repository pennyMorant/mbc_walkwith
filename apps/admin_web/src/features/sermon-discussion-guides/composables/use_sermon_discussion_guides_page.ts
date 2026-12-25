import type {
  SermonDiscussionGuide,
  SermonDiscussionGuideCreateRequest,
  SermonDiscussionGuideUpdateRequest
} from "@mbc/api-contracts";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref } from "vue";

import { formatApiErrorMessage, isApiRequestError } from "@/core/api/api_errors";
import {
  createSermonDiscussionGuide,
  hideSermonDiscussionResponse,
  updateSermonDiscussionGuide
} from "@/core/api/sermon_discussion_guides";
import { renewRefusedSubmission } from "@/core/api/submission_id";
import { useSermonNames } from "@/core/query/use_admin_name_options";
import { useAdminAuthStore } from "@/core/auth/auth_store";
import { useI18n } from "@/core/i18n/i18n";
import { useAdminToast } from "@/core/ui/use_admin_toast";
import { useCommandFailure } from "@/core/ui/use_command_failure";
import type { TranslationDrafts } from "@/features/content-localization/translation_drafts";
import { useDrawerDirtyGuard } from "@/core/ui/use_drawer_dirty_guard";
import { useFormCheck } from "@/core/ui/use_form_check";

import {
  createSermonDiscussionGuideForm,
  createSermonDiscussionLocalIdFactory,
  fillSermonDiscussionGuideForm,
  resetSermonDiscussionGuideForm,
  sermonDiscussionCommandTargetsSelection,
  sermonDiscussionGuideContentLocked,
  sermonDiscussionGuidePayload,
  sermonDiscussionGuideProblems,
  sermonDiscussionGuideStatusOptions
} from "../sermon_discussion_guide_workspace_models";
import { useSermonDiscussionGuideQueries } from "./use_sermon_discussion_guide_queries";

type GuideSaveIntent =
  | {
      guideId: null;
      payload: SermonDiscussionGuideCreateRequest;
      type: "create";
    }
  | {
      guideId: string;
      payload: SermonDiscussionGuideUpdateRequest;
      type: "update";
    };

type HideResponseIntent = {
  guideId: string;
  responseId: string;
};

export function useSermonDiscussionGuidesPage() {
  const queryClient = useQueryClient();
  const authStore = useAdminAuthStore();
  const { t } = useI18n();
  const toast = useAdminToast();
  const selectedGuide = ref<SermonDiscussionGuide | null>(null);
  const activePanel = ref<"guide" | "responses">("guide");
  const hidingResponseId = ref<string | null>(null);
  const reportFailure = useCommandFailure(t);
  const saveErrorMessage = ref("");
  const hideResponseErrorMessage = ref("");
  const nextLocalId = createSermonDiscussionLocalIdFactory();
  const guideForm = reactive(createSermonDiscussionGuideForm());
  const translationDrafts = ref<TranslationDrafts>({});
  const editor = useDrawerDirtyGuard({
    forms: {
      guide: () => guideForm,
      translations: () => translationDrafts.value
    }
  });
  const queries = useSermonDiscussionGuideQueries(selectedGuide);
  const canManage = computed(() => authStore.can("sermon_guides:manage"));
  const canPickSermon = computed(() => authStore.can("sermons:read"));
  const sermonNames = useSermonNames(canPickSermon, () =>
    [...queries.guides.value, selectedGuide.value].flatMap((guide) =>
      guide ? [guide.sermonId] : []
    )
  );
  const canUseAi = computed(() => authStore.can("ai:use"));

  const availableGuideStatusOptions = computed(() =>
    sermonDiscussionGuideStatusOptions(selectedGuide.value)
  );
  const guideContentLocked = computed(() =>
    sermonDiscussionGuideContentLocked(selectedGuide.value, guideForm.status)
  );
  const guideCheck = useFormCheck(() =>
    sermonDiscussionGuideProblems(guideForm, selectedGuide.value?.id ?? null, t)
  );
  const guideErrorMessage = queryErrorMessage(
    queries.guidesInitialError,
    "common.error"
  );
  const guideRefreshErrorMessage = queryErrorMessage(
    queries.guidesRefreshError,
    "sermonGuides.libraryRefreshFailed"
  );
  const responseErrorMessage = queryErrorMessage(
    queries.responsesInitialError,
    "common.error"
  );
  const responseRefreshErrorMessage = queryErrorMessage(
    queries.responsesRefreshError,
    "sermonGuides.responsesRefreshFailed"
  );

  const saveGuideMutation = useMutation({
    mutationFn: (intent: GuideSaveIntent) => {
      if (intent.type === "create") {
        return createSermonDiscussionGuide(intent.payload);
      }
      return updateSermonDiscussionGuide(intent.guideId, intent.payload);
    },
    onSuccess: async (guide, intent) => {
      toast.success(t("action.saved"));
      if (guideSaveIsOpen(intent)) selectGuide(guide);
      await queryClient.invalidateQueries({
        queryKey: ["sermon-discussion-guides"]
      });
      // Chosen again from the old list meanwhile, it still shows the old guide.
      if (selectedGuide.value?.id === guide.id) selectGuide(guide);
    },
    // The form keeps its submission id, so saving again cannot add a second
    // guide. When that id already created another guide, the list reloads and
    // the form keeps what was typed under a new id.
    onError: (error, intent) => {
      reportFailure(
        error,
        guideSaveIsOpen(intent),
        (message) => (saveErrorMessage.value = message)
      );
      if (intent.type === "create") {
        renewRefusedSubmission(guideForm, intent.payload.clientRequestId, error);
        if (isApiRequestError(error) && error.nextAction === "refresh") {
          void queryClient.invalidateQueries({ queryKey: ["sermon-discussion-guides"] });
        }
      }
    }
  });

  const hideResponseMutation = useMutation({
    mutationFn: (intent: HideResponseIntent) =>
      hideSermonDiscussionResponse(intent.responseId),
    onMutate: (intent) => {
      hideResponseErrorMessage.value = "";
      hidingResponseId.value = intent.responseId;
    },
    onSuccess: async (_response, intent) => {
      toast.success(t("action.saved"));
      await queryClient.invalidateQueries({
        queryKey: ["sermon-discussion-responses", intent.guideId]
      });
    },
    onError: (error, intent) =>
      reportFailure(
        error,
        selectedGuide.value?.id === intent.guideId,
        (message) => (hideResponseErrorMessage.value = message)
      ),
    onSettled: (_data, _error, intent) => {
      if (hidingResponseId.value === intent.responseId) {
        hidingResponseId.value = null;
      }
    }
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

  /** Whether the editor shows what a save was sent for: that guide, or that same new one. */
  function guideSaveIsOpen(intent: GuideSaveIntent) {
    return (
      sermonDiscussionCommandTargetsSelection(
        selectedGuide.value?.id ?? null,
        intent.guideId
      ) &&
      (intent.type === "update" ||
        intent.payload.clientRequestId === guideForm.clientRequestId)
    );
  }

  function selectGuide(guide: SermonDiscussionGuide) {
    clearCommandErrors();
    selectedGuide.value = guide;
    guideCheck.reset();
    fillSermonDiscussionGuideForm(guideForm, guide);
    editor.markClean("guide");
  }

  /** Opens a guide chosen in the list; a save of the open one keeps typed translations. */
  function openGuide(guide: SermonDiscussionGuide) {
    translationDrafts.value = {};
    editor.markClean("translations");
    selectGuide(guide);
  }

  function newGuide() {
    clearCommandErrors();
    selectedGuide.value = null;
    activePanel.value = "guide";
    guideCheck.reset();
    resetSermonDiscussionGuideForm(guideForm);
    translationDrafts.value = {};
    editor.markClean();
  }

  function saveGuide() {
    if (
      !canManage.value ||
      saveGuideMutation.isPending.value ||
      !guideCheck.check()
    ) {
      return;
    }
    saveErrorMessage.value = "";
    const payload = sermonDiscussionGuidePayload(guideForm, nextLocalId);
    const guide = selectedGuide.value;
    if (!guide) {
      saveGuideMutation.mutate({ type: "create", guideId: null, payload });
      return;
    }
    const {
      clientRequestId: _clientRequestId,
      sermonId: _sermonId,
      ...updatePayload
    } = payload;
    saveGuideMutation.mutate({
      type: "update",
      guideId: guide.id,
      payload: { ...updatePayload, expectedRevision: guide.revision }
    });
  }

  function hideResponse(responseId: string) {
    if (
      !canManage.value ||
      hideResponseMutation.isPending.value ||
      !selectedGuide.value ||
      !responseId
    ) {
      return;
    }
    hideResponseMutation.mutate({
      guideId: selectedGuide.value.id,
      responseId
    });
  }

  function addQuestion() {
    guideForm.questions.push({
      id: nextLocalId("question"),
      type: "application",
      prompt: "",
      sort: guideForm.questions.length,
      startSeconds: null
    });
  }

  function addActionStep() {
    guideForm.actionSteps.push({
      id: nextLocalId("action"),
      title: "",
      description: "",
      sort: guideForm.actionSteps.length
    });
  }

  function clearCommandErrors() {
    saveErrorMessage.value = "";
    hideResponseErrorMessage.value = "";
  }

  return {
    activePanel,
    addActionStep,
    addPrayerPrompt: () => guideForm.prayerPrompts.push(""),
    addQuestion,
    availableGuideStatusOptions,
    canManage,
    canUseAi,
    editor,
    filters: queries.filters,
    guideFilterState: queries.guideFilterState,
    canPickSermon,
    sermonNames,
    guideContentLocked,
    guideErrorMessage,
    guideErrors: guideCheck.errors,
    guideForm,
    guideRefreshErrorMessage,
    guidePages: queries.guidePages,
    guides: queries.guides,
    guidesQuery: queries.guidesQuery,
    hideResponse,
    hideResponseErrorMessage,
    hidingResponseId,
    newGuide: () => editor.requestLeave(newGuide),
    removeActionStep: (index: number) => guideForm.actionSteps.splice(index, 1),
    removePrayerPrompt: (index: number) =>
      guideForm.prayerPrompts.splice(index, 1),
    removeQuestion: (index: number) => guideForm.questions.splice(index, 1),
    responseErrorMessage,
    responseFilterState: queries.responseFilterState,
    responseFilters: queries.responseFilters,
    responseRefreshErrorMessage,
    responsePages: queries.responsePages,
    responses: queries.responses,
    responsesQuery: queries.responsesQuery,
    saveErrorMessage,
    saveGuide,
    saveGuideMutation,
    selectedGuide,
    selectGuide: (guide: SermonDiscussionGuide) =>
      editor.requestLeave(() => openGuide(guide)),
    t,
    translationDrafts
  };
}
