import type { Sermon } from "@mbc/api-contracts";
import { useMutation } from "@tanstack/vue-query";
import { computed, onBeforeUnmount, ref, type Ref } from "vue";

import {
  deleteAdminSermonAudio,
  getAdminSermonAudioBlob,
  uploadAdminSermonAudio
} from "@/core/api/sermons";
import { absoluteApiUrl } from "@/core/config/env";

import { sermonAudioProblem } from "../sermon_files";

type Translate = (key: string) => string;
type PermissionReader = { can(permission: string): boolean };

type UseSermonAudioStateInput = {
  selectedSermon: Ref<Sermon | null>;
  authStore: PermissionReader;
  t: Translate;
  otherWritePending: Ref<boolean>;
  applySermonResult: (sermon: Sermon) => void;
  reportFailure: (
    error: unknown,
    target: { sermonId: string; revision?: number }
  ) => void;
  resetList: () => void;
};

export function useSermonAudioState(input: UseSermonAudioStateInput) {
  const {
    selectedSermon,
    authStore,
    t,
    otherWritePending,
    applySermonResult,
    reportFailure,
    resetList
  } = input;
  const audioProblem = ref<string | null>(null);
  const audioPreview = ref<{ sermonId: string; url: string } | null>(null);

  const uploadAudioMutation = useMutation({
    mutationFn: (input: { sermonId: string; revision: number; file: File }) => {
      if (!authStore.can("sermons:update")) {
        throw new Error(t("Sermon update access required"));
      }
      return uploadAdminSermonAudio(
        input.sermonId,
        input.revision,
        input.file
      );
    },
    onSuccess: async (sermon, input) => {
      if (
        selectedSermon.value?.id === input.sermonId &&
        selectedSermon.value.revision === input.revision
      ) {
        setAudioPreviewUrl(sermon.id, URL.createObjectURL(input.file));
        applySermonResult(sermon);
      }
      resetList();
    },
    onError: reportFailure
  });

  const loadAudioPreviewMutation = useMutation({
    mutationFn: async (sermonId: string) => {
      const blob = await getAdminSermonAudioBlob(sermonId);
      return {
        sermonId,
        url: URL.createObjectURL(blob)
      };
    },
    onSuccess: ({ sermonId, url }) => {
      if (selectedSermon.value?.id === sermonId) {
        setAudioPreviewUrl(sermonId, url);
      } else {
        URL.revokeObjectURL(url);
      }
    },
    onError: (error, sermonId) => reportFailure(error, { sermonId })
  });

  const deleteAudioMutation = useMutation({
    mutationFn: (input: { sermonId: string; revision: number }) => {
      if (!authStore.can("sermons:update")) {
        throw new Error(t("Sermon update access required"));
      }
      return deleteAdminSermonAudio(input.sermonId, input.revision);
    },
    onSuccess: async (sermon, input) => {
      if (
        selectedSermon.value?.id === input.sermonId &&
        selectedSermon.value.revision === input.revision
      ) {
        clearAudioPreview();
        applySermonResult(sermon);
      }
      resetList();
    },
    onError: reportFailure
  });

  const canUploadAudio = computed(
    () =>
      authStore.can("sermons:update") &&
      !otherWritePending.value &&
      !deleteAudioMutation.isPending.value &&
      !uploadAudioMutation.isPending.value
  );
  const canDeleteAudio = computed(
    () =>
      authStore.can("sermons:update") &&
      !otherWritePending.value &&
      !uploadAudioMutation.isPending.value &&
      !deleteAudioMutation.isPending.value
  );
  const canLoadAudioPreview = computed(
    () =>
      !otherWritePending.value &&
      !uploadAudioMutation.isPending.value &&
      !deleteAudioMutation.isPending.value &&
      !loadAudioPreviewMutation.isPending.value
  );

  const publicAudioUrl = computed(() => {
    const audio = selectedSermon.value?.audio;
    if (
      !audio?.url ||
      audio.status !== "ready" ||
      selectedSermon.value?.status !== "published"
    ) {
      return null;
    }
    return absoluteApiUrl(audio.url, window.location.href);
  });

  const audioPlaybackUrl = computed(() => {
    if (
      selectedSermon.value &&
      audioPreview.value?.sermonId === selectedSermon.value.id
    ) {
      return audioPreview.value.url;
    }
    return publicAudioUrl.value;
  });

  onBeforeUnmount(() => {
    clearAudioPreview();
  });

  function clearAudioPreviewForOtherSermon(sermonId: string) {
    audioProblem.value = null;
    if (audioPreview.value && audioPreview.value.sermonId !== sermonId) {
      clearAudioPreview();
    }
  }

  function setAudioPreviewUrl(sermonId: string, url: string) {
    clearAudioPreview();
    audioPreview.value = { sermonId, url };
  }

  function clearAudioPreview() {
    if (audioPreview.value) {
      URL.revokeObjectURL(audioPreview.value.url);
    }
    audioPreview.value = null;
  }

  /** Uploads to the open sermon, or to one just created. */
  function uploadAudio(file: File, target = selectedSermon.value) {
    if (!target || !canUploadAudio.value) return;
    audioProblem.value = sermonAudioProblem(file, t);
    if (audioProblem.value) return;
    uploadAudioMutation.mutate({
      sermonId: target.id,
      revision: target.revision,
      file
    });
  }

  function loadSelectedAudioPreview() {
    const sermon = selectedSermon.value;
    if (
      !sermon ||
      sermon.audio.status !== "ready" ||
      !canLoadAudioPreview.value
    ) {
      return;
    }
    loadAudioPreviewMutation.mutate(sermon.id);
  }

  function deleteCurrentAudio() {
    const sermon = selectedSermon.value;
    if (!sermon || !canDeleteAudio.value) {
      return;
    }
    deleteAudioMutation.mutate({
      sermonId: sermon.id,
      revision: sermon.revision
    });
  }

  return {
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
  };
}
