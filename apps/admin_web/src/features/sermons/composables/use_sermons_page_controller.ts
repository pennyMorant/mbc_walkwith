import type { Sermon } from "@mbc/api-contracts";
import { useMutation, useQueryClient } from "@tanstack/vue-query";
import { computed, ref } from "vue";

import { isApiRequestError } from "@/core/api/api_errors";
import {
  createLocalSermonDraft,
  updateAdminSermon
} from "@/core/api/sermons";
import { renewRefusedSubmission } from "@/core/api/submission_id";
import { useAdminAuthStore } from "@/core/auth/auth_store";
import { useI18n } from "@/core/i18n/i18n";
import type { TranslationDrafts } from "@/features/content-localization/translation_drafts";
import { useDrawerDirtyGuard } from "@/core/ui/use_drawer_dirty_guard";
import type { SermonPipelineAction } from "../sermon_pipeline";
import {
  finishManualSermonCreate,
  isManualSermonCreateViewCurrent,
  manualSermonCreateIntent,
  sermonCommandIntent,
  sermonUpdateIntent,
  type SermonUpdateIntent
} from "../sermon_mutation_models";
import { useSermonCommandAnswers } from "./use_sermon_command_answers";
import { useSermonAiDrafts } from "./use_sermon_ai_drafts";
import { useSermonAudioState } from "./use_sermon_audio_state";
import {
  clearSermonFailures,
  useSelectedSermonErrorMessage
} from "./use_sermon_command_feedback";
import { useSermonEditorForms } from "./use_sermon_editor_forms";
import { useSermonLibraryQuery } from "./use_sermon_library_query";
import { useSermonPipelineState } from "./use_sermon_pipeline_state";
import { useSermonStatusMutations } from "./use_sermon_status_mutations";
import { useSermonWorkflow } from "./use_sermon_workflow";

export function useSermonsPageController() {
  const queryClient = useQueryClient();
  const authStore = useAdminAuthStore();
  const { locale, t } = useI18n();
  const selectedSermon = ref<Sermon | null>(null);
  const detailDrawer = ref(false);
  const createDrawer = ref(false);
  const activeDetailTab = ref("pipeline");
  const {
    filterState,
    filters,
    sermonsQuery,
    facetsQuery,
    topicOptions,
    sermons,
    nextCursor,
    refreshList,
    loadMore
  } = useSermonLibraryQuery(queryClient);

  const {
    editForm,
    manualSermonForm,
    selectedManualManuscriptFile,
    selectedTranscriptFile,
    manualManuscriptImportPending,
    manualManuscriptImportError,
    transcriptImportPending,
    transcriptImportError,
    reviewChecks,
    isReviewReady,
    manualSermonCheck,
    cleanedOutline,
    cleanedReferences,
    applySermonToDetail,
    resetManualSermonForm: resetManualSermonFields,
    importManualManuscriptFile,
    importTranscriptFile,
    buildUpdatePayload,
    addOutlineItem,
    removeOutlineItem,
    moveOutlineItem,
    addReference,
    removeReference
  } = useSermonEditorForms({ selectedSermon, t });
  const translationDrafts = ref<TranslationDrafts>({});
  const editor = useDrawerDirtyGuard({
    drawer: detailDrawer,
    forms: {
      sermon: () => editForm,
      translations: () => translationDrafts.value
    }
  });
  function fillEditor(sermon: Sermon) {
    applySermonToDetail(sermon);
    translationDrafts.value = {};
    editor.markClean();
  }

  const {
    sermonWorkflowRefreshing,
    refreshSelectedSermonWorkflow
  } = useSermonWorkflow({
    selectedSermon,
    refillEditor: (sermon) =>
      editor.refill("sermon", () => applySermonToDetail(sermon))
  });

  const {
    sermonAiResource,
    sermonSummaryAiInput,
    sermonOutlineAiInput,
    applySermonSummaryDraft,
    applySermonOutlineDraft
  } = useSermonAiDrafts({
    selectedSermon,
    editForm
  });

  const {
    applyServerSermonResult,
    applyUpdateResult,
    reportCommandFailure,
    reportFailure
  } = useSermonCommandAnswers({
    selectedSermon,
    detailDrawer,
    refillEditor: (sermon, sent) =>
      editor.refill("sermon", () => applySermonToDetail(sermon), sent),
    refreshList,
    t
  });

  const createManualSermonMutation = useMutation({
    mutationFn: (intent: ReturnType<typeof manualSermonCreateIntent>) => {
      if (!authStore.can("sermons:create")) {
        throw new Error(t("Sermon create access required"));
      }
      return createLocalSermonDraft(intent.draft);
    },
    onSuccess: async (sermon, intent) => {
      const viewCurrent = isManualSermonCreateViewCurrent(
        selectedSermon.value,
        {
          detailDrawerOpen: detailDrawer.value,
          createDrawerOpen: createDrawer.value
        },
        manualSermonForm.clientRequestId,
        intent
      );
      finishManualSermonCreate(manualSermonForm, intent, resetManualSermonFields);
      if (viewCurrent) {
        createDrawer.value = false;
        openSermon(sermon);
        activeDetailTab.value = sermon.transcript?.text
          ? "transcript"
          : "metadata";
      }
      refreshList();
    },
    // The form keeps its submission id, so creating again cannot add a
    // second draft; a refusal asking for a refresh reloads the library, and
    // when this id already created another draft the form gets a new one.
    onError: (error, intent) => {
      reportCommandFailure(
        error,
        createDrawer.value &&
          manualSermonForm.clientRequestId === intent.draft.clientRequestId
      );
      renewRefusedSubmission(
        manualSermonForm,
        intent.draft.clientRequestId,
        error
      );
      if (isApiRequestError(error) && error.nextAction === "refresh") {
        refreshList();
      }
    }
  });

  const updateMutation = useMutation({
    mutationFn: (intent: SermonUpdateIntent) => {
      if (!authStore.can("sermons:update")) {
        throw new Error(t("Sermon update access required"));
      }
      return updateAdminSermon(
        intent.sermonId,
        intent.revision,
        intent.payload
      );
    },
    onSuccess: applyUpdateResult,
    onError: reportFailure
  });
  
  const {
    archiveMutation,
    deleteMutation,
    markFailedMutation,
    publishMutation,
    returnDraftMutation,
    saveAndPublishMutation,
    saveAndReviewMutation,
    submitReviewMutation
  } = useSermonStatusMutations({
    selectedSermon,
    detailDrawer,
    authStore,
    t,
    applySermonResult: applyServerSermonResult,
    applyUpdateResult,
    reportFailure,
    refreshList
  });

  const sermonRecordCommandPending = computed(
    () =>
      updateMutation.isPending.value ||
      submitReviewMutation.isPending.value ||
      saveAndReviewMutation.isPending.value ||
      saveAndPublishMutation.isPending.value ||
      returnDraftMutation.isPending.value ||
      markFailedMutation.isPending.value ||
      publishMutation.isPending.value ||
      archiveMutation.isPending.value ||
      deleteMutation.isPending.value
  );

  const {
    selectedAudioFile,
    pendingAudioFile,
    pendingAudioValidation,
    canUploadAudio,
    canDeleteAudio,
    canLoadAudioPreview,
    audioPlaybackUrl,
    uploadAudioMutation,
    loadAudioPreviewMutation,
    deleteAudioMutation,
    uploadSelectedAudio,
    loadSelectedAudioPreview,
    deleteCurrentAudio,
    clearAudioPreviewForOtherSermon
  } = useSermonAudioState({
    selectedSermon,
    activeDetailTab,
    authStore,
    t,
    otherWritePending: sermonRecordCommandPending,
    applySermonResult: applyServerSermonResult,
    reportFailure,
    resetList: refreshList
  });

  const sermonWritePending = computed(
    () =>
      sermonRecordCommandPending.value ||
      uploadAudioMutation.isPending.value ||
      deleteAudioMutation.isPending.value
  );

  const sermonRecordMutations = [
    updateMutation,
    submitReviewMutation,
    saveAndReviewMutation,
    saveAndPublishMutation,
    returnDraftMutation,
    markFailedMutation,
    publishMutation,
    archiveMutation,
    deleteMutation
  ];
  const sermonMutationErrorMessage = useSelectedSermonErrorMessage(
    selectedSermon,
    sermonRecordMutations,
    t
  );
  const sermonAudioMutations = [
    uploadAudioMutation,
    loadAudioPreviewMutation,
    deleteAudioMutation
  ];
  const sermonAudioErrorMessage = useSelectedSermonErrorMessage(
    selectedSermon,
    sermonAudioMutations,
    t
  );
  const {
    sermonPipelineSteps,
    sermonPipelineProgress,
    nextSermonPipelineStep
  } = useSermonPipelineState({
    selectedSermon,
    editForm,
    authStore,
    t,
    cleanedOutline,
    cleanedReferences,
    reviewChecks,
    isReviewReady,
    saveAndReviewPending: saveAndReviewMutation.isPending,
    saveAndPublishPending: saveAndPublishMutation.isPending
  });
  function openSermon(sermon: Sermon) {
    createDrawer.value = false;
    clearAudioPreviewForOtherSermon(sermon.id);
    clearSermonFailures([...sermonRecordMutations, ...sermonAudioMutations]);
    fillEditor(sermon);
    activeDetailTab.value = "pipeline";
    detailDrawer.value = true;
  }
  
  function runPipelineAction(action: SermonPipelineAction) {
    if (action.disabled || sermonWritePending.value) {
      return;
    }
    if (action.id === "open_audio") {
      activeDetailTab.value = "audio";
      return;
    }
    if (action.id === "open_transcript") {
      activeDetailTab.value = "transcript";
      return;
    }
    if (action.id === "open_outline") {
      activeDetailTab.value = "outline";
      return;
    }
    if (action.id === "open_references") {
      activeDetailTab.value = "references";
      return;
    }
    if (action.id === "save_review") {
      saveCurrentSermonForReview();
      return;
    }
    saveAndPublishCurrentSermon();
  }

  function createManualSermon() {
    if (
      !authStore.can("sermons:create") ||
      manualManuscriptImportPending.value ||
      createManualSermonMutation.isPending.value ||
      !manualSermonCheck.check()
    ) {
      return;
    }
    createManualSermonMutation.mutate(
      manualSermonCreateIntent(manualSermonForm, {
        selectedSermonId: selectedSermon.value?.id ?? null,
        detailDrawerOpen: detailDrawer.value,
        createDrawerOpen: createDrawer.value
      })
    );
  }

  /** The header's New sermon: the create drawer replaces an open sermon. */
  function openCreateSermon() {
    if (!authStore.can("sermons:create")) {
      return;
    }
    editor.requestLeave(() => {
      detailDrawer.value = false;
      manualSermonCheck.reset();
      createDrawer.value = true;
    });
  }

  /** Cancel clears the draft; closing the drawer otherwise keeps it. */
  function cancelCreateSermon() {
    resetManualSermonFields();
    createManualSermonMutation.reset();
    createDrawer.value = false;
  }

  function saveCurrentSermon() {
    if (
      !selectedSermon.value ||
      !authStore.can("sermons:update") ||
      sermonWritePending.value
    ) {
      return;
    }
    updateMutation.mutate(
      sermonUpdateIntent(
        selectedSermon.value.id,
        selectedSermon.value.revision,
        buildUpdatePayload(),
        editor.values("sermon")
      )
    );
  }

  function saveCurrentSermonForReview() {
    if (
      !selectedSermon.value ||
      !authStore.can("sermons:update") ||
      !isReviewReady.value ||
      sermonWritePending.value
    ) {
      return;
    }
    saveAndReviewMutation.mutate(
      sermonUpdateIntent(
        selectedSermon.value.id,
        selectedSermon.value.revision,
        buildUpdatePayload("needs_review"),
        editor.values("sermon")
      )
    );
  }

  function saveAndPublishCurrentSermon() {
    if (
      !selectedSermon.value ||
      !authStore.can("sermons:update") ||
      !authStore.can("sermons:publish") ||
      !isReviewReady.value ||
      sermonWritePending.value
    ) {
      return;
    }
    saveAndPublishMutation.mutate(
      sermonUpdateIntent(
        selectedSermon.value.id,
        selectedSermon.value.revision,
        buildUpdatePayload("published"),
        editor.values("sermon")
      )
    );
  }

  function submitCurrentSermonReview() {
    if (
      !selectedSermon.value ||
      selectedSermon.value.status === "needs_review" ||
      selectedSermon.value.status === "published" ||
      !authStore.can("sermons:update") ||
      !isReviewReady.value ||
      sermonWritePending.value
    ) {
      return;
    }
    submitReviewMutation.mutate(
      sermonCommandIntent(
        selectedSermon.value.id,
        selectedSermon.value.revision
      )
    );
  }

  function publishCurrentSermon() {
    if (
      !selectedSermon.value ||
      selectedSermon.value.status === "published" ||
      !authStore.can("sermons:publish") ||
      !isReviewReady.value ||
      sermonWritePending.value
    ) {
      return;
    }
    publishMutation.mutate(
      sermonCommandIntent(
        selectedSermon.value.id,
        selectedSermon.value.revision
      )
    );
  }

  function returnCurrentSermonDraft() {
    if (
      !selectedSermon.value ||
      selectedSermon.value.status === "draft" ||
      !authStore.can("sermons:update") ||
      sermonWritePending.value
    ) {
      return;
    }
    returnDraftMutation.mutate(
      sermonCommandIntent(
        selectedSermon.value.id,
        selectedSermon.value.revision
      )
    );
  }

  function markCurrentSermonFailed() {
    if (
      !selectedSermon.value ||
      selectedSermon.value.status === "failed" ||
      !authStore.can("sermons:update") ||
      sermonWritePending.value
    ) {
      return;
    }
    markFailedMutation.mutate(
      sermonCommandIntent(
        selectedSermon.value.id,
        selectedSermon.value.revision
      )
    );
  }

  function archiveCurrentSermon() {
    if (
      !selectedSermon.value ||
      !authStore.can("sermons:update") ||
      sermonWritePending.value
    ) {
      return;
    }
    archiveMutation.mutate(
      sermonCommandIntent(
        selectedSermon.value.id,
        selectedSermon.value.revision
      )
    );
  }

  function deleteCurrentSermon() {
    if (
      !selectedSermon.value ||
      !authStore.can("sermons:update") ||
      sermonWritePending.value
    ) {
      return;
    }
    deleteMutation.mutate(
      sermonCommandIntent(
        selectedSermon.value.id,
        selectedSermon.value.revision
      )
    );
  }

  return {
    activeDetailTab,
    addOutlineItem,
    addReference,
    archiveCurrentSermon,
    archiveMutation,
    audioPlaybackUrl,
    authStore,
    canDeleteAudio,
    canLoadAudioPreview,
    canUploadAudio,
    cleanedOutline,
    cleanedReferences,
    cancelCreateSermon,
    createDrawer,
    createManualSermon,
    createManualSermonMutation,
    deleteCurrentAudio,
    deleteCurrentSermon,
    deleteAudioMutation,
    deleteMutation,
    detailDrawer: editor.drawer,
    translationDrafts,
    editForm,
    editor,
    filters,
    importManualManuscriptFile,
    importTranscriptFile,
    isReviewReady,
    loadAudioPreviewMutation,
    loadSelectedAudioPreview,
    loadMore,
    manualManuscriptImportError,
    manualManuscriptImportPending,
    manualSermonErrors: manualSermonCheck.errors,
    manualSermonForm,
    markCurrentSermonFailed,
    markFailedMutation,
    moveOutlineItem,
    nextCursor,
    nextSermonPipelineStep,
    openCreateSermon,
    openSermon,
    pendingAudioFile,
    pendingAudioValidation,
    publishCurrentSermon,
    publishMutation,
    refreshSelectedSermonWorkflow,
    removeOutlineItem,
    removeReference,
    refreshList,
    filterState,
    returnCurrentSermonDraft,
    returnDraftMutation,
    reviewChecks,
    runPipelineAction,
    saveAndPublishCurrentSermon,
    saveAndPublishMutation,
    saveCurrentSermon,
    saveCurrentSermonForReview,
    saveAndReviewMutation,
    selectedAudioFile,
    selectedManualManuscriptFile,
    selectedSermon,
    selectedTranscriptFile,
    transcriptImportError,
    transcriptImportPending,
    sermonAiResource,
    sermonAudioErrorMessage,
    sermonSummaryAiInput,
    sermonOutlineAiInput,
    sermonMutationErrorMessage,
    sermonPipelineProgress,
    sermonPipelineSteps,
    sermonWorkflowRefreshing,
    sermonRecordCommandPending,
    sermonWritePending,
    sermons,
    sermonsQuery,
    facetsQuery,
    topicOptions,
    submitCurrentSermonReview,
    submitReviewMutation,
    locale,
    t,
    updateMutation,
    uploadSelectedAudio,
    uploadAudioMutation,
    applySermonSummaryDraft,
    applySermonOutlineDraft
  };
}
