import type { Sermon } from "@mbc/api-contracts";
import { useMutation } from "@tanstack/vue-query";
import type { Ref } from "vue";

import {
  archiveAdminSermon,
  deleteAdminSermon,
  markAdminSermonFailed,
  publishAdminSermon,
  returnAdminSermonDraft,
  submitAdminSermonReview,
  updateAdminSermon
} from "@/core/api/sermons";
import {
  isCurrentSermonIntent,
  type SermonCommandIntent,
  type SermonUpdateIntent
} from "../sermon_mutation_models";

type PermissionReader = { can(permission: string): boolean };
type Translate = (key: string) => string;

type UseSermonStatusMutationsInput = {
  selectedSermon: Ref<Sermon | null>;
  detailDrawer: Ref<boolean>;
  authStore: PermissionReader;
  t: Translate;
  applySermonResult: (sermon: Sermon) => void;
  applyUpdateResult: (sermon: Sermon, intent: SermonUpdateIntent) => void;
  reportFailure: (error: unknown, intent: SermonCommandIntent) => void;
  refreshList: () => unknown;
};

export function useSermonStatusMutations(
  input: UseSermonStatusMutationsInput
) {
  const {
    selectedSermon,
    detailDrawer,
    authStore,
    t,
    applySermonResult,
    applyUpdateResult,
    reportFailure,
    refreshList
  } = input;

  function requireUpdateAccess() {
    if (!authStore.can("sermons:update")) {
      throw new Error(t("Sermon update access required"));
    }
  }

  function requirePublishAccess() {
    if (!authStore.can("sermons:publish")) {
      throw new Error(t("Publish access required"));
    }
  }

  function applyCommandResult(sermon: Sermon, intent: SermonCommandIntent) {
    if (isCurrentSermonIntent(selectedSermon.value, intent)) {
      applySermonResult(sermon);
    }
    refreshList();
  }

  const publishMutation = useMutation({
    mutationFn: (intent: SermonCommandIntent) => {
      requirePublishAccess();
      return publishAdminSermon(intent.sermonId, intent.revision);
    },
    onSuccess: applyCommandResult,
    onError: reportFailure
  });

  const saveAndReviewMutation = useMutation({
    mutationFn: (intent: SermonUpdateIntent) => {
      requireUpdateAccess();
      return updateAdminSermon(
        intent.sermonId,
        intent.revision,
        intent.payload
      );
    },
    onSuccess: applyUpdateResult,
    onError: reportFailure
  });

  const saveAndPublishMutation = useMutation({
    mutationFn: (intent: SermonUpdateIntent) => {
      requireUpdateAccess();
      requirePublishAccess();
      return updateAdminSermon(
        intent.sermonId,
        intent.revision,
        intent.payload
      );
    },
    onSuccess: applyUpdateResult,
    onError: reportFailure
  });

  const submitReviewMutation = commandMutation(
    submitAdminSermonReview,
    requireUpdateAccess,
    applyCommandResult,
    reportFailure
  );
  const returnDraftMutation = commandMutation(
    returnAdminSermonDraft,
    requireUpdateAccess,
    applyCommandResult,
    reportFailure
  );
  const markFailedMutation = commandMutation(
    markAdminSermonFailed,
    requireUpdateAccess,
    applyCommandResult,
    reportFailure
  );
  const archiveMutation = commandMutation(
    archiveAdminSermon,
    requireUpdateAccess,
    applyCommandResult,
    reportFailure
  );

  const deleteMutation = useMutation({
    mutationFn: async (intent: SermonCommandIntent) => {
      requireUpdateAccess();
      await deleteAdminSermon(intent.sermonId, intent.revision);
    },
    onSuccess: (_result, intent) => {
      if (isCurrentSermonIntent(selectedSermon.value, intent)) {
        selectedSermon.value = null;
        detailDrawer.value = false;
      }
      refreshList();
    },
    onError: reportFailure
  });

  return {
    archiveMutation,
    deleteMutation,
    markFailedMutation,
    publishMutation,
    returnDraftMutation,
    saveAndPublishMutation,
    saveAndReviewMutation,
    submitReviewMutation
  };
}

function commandMutation(
  command: (sermonId: string, revision: number) => Promise<Sermon>,
  assertAccess: () => void,
  onSuccess: (sermon: Sermon, intent: SermonCommandIntent) => void,
  onError: (error: unknown, intent: SermonCommandIntent) => void
) {
  return useMutation({
    mutationFn: (intent: SermonCommandIntent) => {
      assertAccess();
      return command(intent.sermonId, intent.revision);
    },
    onSuccess,
    onError
  });
}
