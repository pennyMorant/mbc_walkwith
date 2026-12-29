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
import { uploadMediaImage } from "@/core/api/media";
import { retryableUpload } from "@/core/api/retryable_upload";
import { useI18n } from "@/core/i18n/i18n";
import type { TranslationDrafts } from "@/features/content-localization/translation_drafts";
import { useDrawerDirtyGuard } from "@/core/ui/use_drawer_dirty_guard";
import { sermonAudioProblem, sermonCoverProblem } from "../sermon_files";
import {
  finishManualSermonCreate,
  isManualSermonCreateViewCurrent,
  manualSermonCreateIntent,
  type ManualSermonCreateIntent,
  sermonCommandIntent,
  sermonUpdateIntent,
  type SermonUpdateIntent
} from "../sermon_mutation_models";
import { useSermonCommandAnswers } from "./use_sermon_command_answers";
import { useSermonAiDrafts } from "./use_sermon_ai_drafts";
import { useSermonDiscussion } from "./use_sermon_discussion";
import { useSermonAudioState } from "./use_sermon_audio_state";
import {
  clearSermonFailures,
  useSelectedSermonErrorMessage
} from "./use_sermon_command_feedback";
import {
  useSermonEditorForms,
  type SermonMissing
} from "./use_sermon_editor_forms";
import { useSermonLibraryQuery } from "./use_sermon_library_query";
import { useSermonStatusMutations } from "./use_sermon_status_mutations";

export function useSermonsPageController() {
  const queryClient = useQueryClient();
  const authStore = useAdminAuthStore();
  const { locale, t } = useI18n();
  const selectedSermon = ref<Sermon | null>(null);
  const detailDrawer = ref(false);
  const createDrawer = ref(false);
  /** The audio chosen for a new sermon; it is uploaded once the draft is there. */
  const manualAudioFile = ref<File | null>(null);
  /** The cover chosen for it; it is uploaded first, and named by the draft. */
  const manualCoverFile = ref<File | null>(null);
  const uploadCover = retryableUpload(uploadMediaImage);
  /** The folded parts of the editor that are open. */
  const openParts = ref<string[]>([]);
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
    manualManuscriptImportPending,
    manualManuscriptImportError,
    transcriptImportPending,
    transcriptImportError,
    missing,
    detailsCheck,
    manualSermonCheck,
    referenceCheck,
    applySermonToDetail,
    resetManualSermonForm: resetManualSermonFields,
    importManualManuscriptFile,
    importTranscriptFile,
    buildUpdatePayload,
    addReference,
    removeReference
  } = useSermonEditorForms({ selectedSermon, t });
  const translationDrafts = ref<TranslationDrafts>({});
  const discussion = useSermonDiscussion({
    sermonId: () => (detailDrawer.value ? (selectedSermon.value?.id ?? null) : null),
    isDirty: () => editor.isFormDirty("discussion"),
    markClean: () => editor.markClean("discussion")
  });
  const editor = useDrawerDirtyGuard({
    drawer: detailDrawer,
    forms: {
      sermon: () => editForm,
      discussion: () => discussion.form,
      translations: () => translationDrafts.value
    }
  });
  function fillEditor(sermon: Sermon) {
    referenceCheck.reset();
    detailsCheck.reset();
    applySermonToDetail(sermon);
    translationDrafts.value = {};
    discussion.open(sermon.id);
    editor.markClean();
  }

  const {
    sermonAiResource,
    sermonSummaryAiInput,
    applySermonSummaryDraft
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
    mutationFn: async (
      intent: ManualSermonCreateIntent & {
        audioFile: File | null;
        coverFile: File | null;
      }
    ) => {
      if (!authStore.can("sermons:create")) {
        throw new Error(t("Sermon create access required"));
      }
      const cover = intent.coverFile
        ? await uploadCover(intent.coverFile, intent.draft.title)
        : null;
      return createLocalSermonDraft({
        ...intent.draft,
        coverMediaId: cover?.id ?? null
      });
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
      }
      if (manualCoverFile.value === intent.coverFile) {
        manualCoverFile.value = null;
      }
      refreshList();
      if (intent.audioFile) {
        if (manualAudioFile.value === intent.audioFile) {
          manualAudioFile.value = null;
        }
        uploadAudio(intent.audioFile, sermon);
      }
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

  async function saveSermon(intent: SermonUpdateIntent) {
    if (intent.discussion) await discussion.save(intent.discussion);
    return updateAdminSermon(intent.sermonId, intent.revision, intent.payload);
  }

  const updateMutation = useMutation({
    mutationFn: (intent: SermonUpdateIntent) => {
      if (!authStore.can("sermons:update")) {
        throw new Error(t("Sermon update access required"));
      }
      return saveSermon(intent);
    },
    onSuccess: applyUpdateResult,
    onError: reportFailure
  });
  
  const {
    archiveMutation,
    deleteMutation,
    returnDraftMutation,
    saveAndPublishMutation,
    saveAndReviewMutation
  } = useSermonStatusMutations({
    selectedSermon,
    detailDrawer,
    authStore,
    t,
    saveSermon,
    applySermonResult: applyServerSermonResult,
    applyUpdateResult,
    reportFailure,
    refreshList
  });

  const sermonRecordCommandPending = computed(
    () =>
      updateMutation.isPending.value ||
      saveAndReviewMutation.isPending.value ||
      saveAndPublishMutation.isPending.value ||
      returnDraftMutation.isPending.value ||
      archiveMutation.isPending.value ||
      deleteMutation.isPending.value
  );

  const {
    audioProblem,
    canUploadAudio,
    canDeleteAudio,
    audioPlaybackUrl,
    uploadAudioMutation,
    loadAudioPreviewMutation,
    deleteAudioMutation,
    uploadAudio,
    loadSelectedAudioPreview,
    deleteCurrentAudio,
    clearAudioPreviewForOtherSermon
  } = useSermonAudioState({
    selectedSermon,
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
    saveAndReviewMutation,
    saveAndPublishMutation,
    returnDraftMutation,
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
  function openSermon(sermon: Sermon) {
    createDrawer.value = false;
    clearAudioPreviewForOtherSermon(sermon.id);
    clearSermonFailures([...sermonRecordMutations, ...sermonAudioMutations]);
    fillEditor(sermon);
    openParts.value = [];
    detailDrawer.value = true;
  }
  
  function createManualSermon() {
    if (
      !authStore.can("sermons:create") ||
      manualManuscriptImportPending.value ||
      createManualSermonMutation.isPending.value ||
      (manualAudioFile.value && sermonAudioProblem(manualAudioFile.value, t)) ||
      (manualCoverFile.value && sermonCoverProblem(manualCoverFile.value, t)) ||
      !manualSermonCheck.check()
    ) {
      return;
    }
    createManualSermonMutation.mutate({
      ...manualSermonCreateIntent(manualSermonForm, {
        selectedSermonId: selectedSermon.value?.id ?? null,
        detailDrawerOpen: detailDrawer.value,
        createDrawerOpen: createDrawer.value
      }),
      audioFile: manualAudioFile.value,
      coverFile: manualCoverFile.value
    });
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
    manualAudioFile.value = null;
    manualCoverFile.value = null;
    createManualSermonMutation.reset();
    createDrawer.value = false;
  }

  /**
   * Before a save: the details every sermon has, and no reference with words
   * but no verse, which would be left out.
   */
  function formComplete() {
    if (!detailsCheck.check()) {
      goToPart("details");
      return false;
    }
    if (referenceCheck.check()) return true;
    openParts.value = [...new Set([...openParts.value, "references"])];
    return false;
  }

  function goToPart(part: SermonMissing["part"]) {
    document
      .getElementById(`sermon-${part}`)
      ?.scrollIntoView({ block: "start", behavior: "smooth" });
  }

  function saveWith(
    mutation: { mutate: (intent: SermonUpdateIntent) => void },
    status?: "needs_review" | "published"
  ) {
    const sermon = selectedSermon.value;
    if (
      !sermon ||
      !authStore.can("sermons:update") ||
      sermonWritePending.value ||
      !formComplete()
    ) {
      return;
    }
    if (status && missing.value[0]) {
      goToPart(missing.value[0].part);
      return;
    }
    mutation.mutate(
      sermonUpdateIntent(
        sermon.id,
        sermon.revision,
        buildUpdatePayload(status),
        discussion.pendingSave(sermon.id),
        editor.values("sermon")
      )
    );
  }

  const saveCurrentSermon = () => saveWith(updateMutation);
  const submitCurrentSermonReview = () =>
    saveWith(saveAndReviewMutation, "needs_review");

  function publishCurrentSermon() {
    if (authStore.can("sermons:publish")) {
      saveWith(saveAndPublishMutation, "published");
    }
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
    addReference,
    applySermonSummaryDraft,
    archiveCurrentSermon,
    audioPlaybackUrl,
    audioProblem,
    authStore,
    canDeleteAudio,
    canUploadAudio,
    cancelCreateSermon,
    createDrawer,
    createManualSermon,
    createManualSermonMutation,
    deleteAudioMutation,
    deleteCurrentAudio,
    deleteCurrentSermon,
    detailDrawer: editor.drawer,
    detailsErrors: detailsCheck.errors,
    discussionCount: discussion.count,
    discussionForm: discussion.form,
    discussionQuery: discussion.query,
    editForm,
    editor,
    facetsQuery,
    filterState,
    filters,
    goToPart,
    importManualManuscriptFile,
    importTranscriptFile,
    loadAudioPreviewMutation,
    loadMore,
    loadSelectedAudioPreview,
    locale,
    manualAudioFile,
    manualCoverFile,
    manualManuscriptImportError,
    manualManuscriptImportPending,
    manualSermonErrors: manualSermonCheck.errors,
    manualSermonForm,
    missing,
    nextCursor,
    openCreateSermon,
    openParts,
    openSermon,
    publishCurrentSermon,
    referenceErrors: referenceCheck.errors,
    refreshList,
    removeReference,
    returnCurrentSermonDraft,
    saveAndPublishMutation,
    saveAndReviewMutation,
    saveCurrentSermon,
    selectedSermon,
    sermonAiResource,
    sermonAudioErrorMessage,
    sermonMutationErrorMessage,
    sermonRecordCommandPending,
    sermonSummaryAiInput,
    sermonWritePending,
    sermons,
    sermonsQuery,
    submitCurrentSermonReview,
    t,
    topicOptions,
    transcriptImportError,
    transcriptImportPending,
    translationDrafts,
    updateMutation,
    uploadAudio,
    uploadAudioMutation
  };
}
