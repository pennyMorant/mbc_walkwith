<script setup lang="ts">
import type { Sermon } from "@mbc/api-contracts";
import { computed, ref } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import AdminConfirmAction from "@/core/ui/AdminConfirmAction.vue";
import { useConfirmAction, withNames } from "@/core/ui/use_confirm_action";

import {
  formatSermonFileSize,
  formatSermonLength,
  sermonAudioAccept
} from "../sermon_files";
import { sermonAudioFormat } from "../sermon_presenters";

/** The sermon's audio: a chosen file is uploaded at once. */
const props = defineProps<{
  sermon: Sermon;
  playbackUrl: string | null;
  problem: string | null;
  errorMessage: string;
  canUpload: boolean;
  canDelete: boolean;
  uploading: boolean;
  deleting: boolean;
  loadingPlayback: boolean;
}>();

const emit = defineEmits<{
  upload: [file: File];
  listen: [];
  delete: [];
}>();

const { t } = useI18n();
const confirm = useConfirmAction();
const picker = ref<HTMLInputElement | null>(null);
const ready = computed(() => props.sermon.audio.status === "ready");
const facts = computed(() => {
  const { audio, durationSeconds } = props.sermon;
  return [
    audio.fileName,
    durationSeconds ? formatSermonLength(durationSeconds) : null,
    sermonAudioFormat(audio.mimeType),
    formatSermonFileSize(audio.sizeBytes)
  ]
    .filter(Boolean)
    .join(" · ");
});

function chosen(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (file) emit("upload", file);
}

function askDelete() {
  confirm.ask({
    title: t("confirm.sermonAudioDelete.title"),
    message: withNames(t("confirm.sermonAudioDelete.message"), {
      name: props.sermon.title
    }),
    confirmLabel: t("Delete audio"),
    action: () => emit("delete")
  });
}
</script>

<template>
  <div>
    <template v-if="ready">
      <audio v-if="playbackUrl" class="sermon-audio__player" :src="playbackUrl" controls />
      <p class="sermon-audio__facts">{{ facts }}</p>
    </template>
    <p v-else class="sermon-audio__facts">
      {{ uploading ? t("sermons.audioUploading") : t("sermons.audioUploadHelp") }}
    </p>
    <v-progress-linear
      v-if="uploading"
      indeterminate
      color="primary"
      class="mb-3"
      :aria-label="t('sermons.audioUploading')"
    />
    <v-alert v-if="problem || errorMessage" type="error" variant="tonal" class="mb-3">
      {{ problem || errorMessage }}
    </v-alert>
    <div class="d-flex flex-wrap ga-2">
      <v-btn
        v-if="ready && !playbackUrl"
        variant="outlined"
        prepend-icon="mdi-play"
        :loading="loadingPlayback"
        @click="emit('listen')"
      >
        {{ t("sermons.listen") }}
      </v-btn>
      <v-btn
        variant="outlined"
        prepend-icon="mdi-upload"
        :loading="uploading"
        :disabled="!canUpload"
        @click="picker?.click()"
      >
        {{ ready ? t("sermons.replaceAudio") : t("Upload audio") }}
      </v-btn>
      <v-btn
        v-if="ready && sermon.status !== 'published'"
        color="error"
        variant="text"
        :loading="deleting"
        :disabled="!canDelete"
        @click="askDelete"
      >
        {{ t("Delete audio") }}
      </v-btn>
    </div>
    <input ref="picker" type="file" hidden :accept="sermonAudioAccept" @change="chosen" />
    <AdminConfirmAction :confirm="confirm" />
  </div>
</template>

<style scoped>
.sermon-audio__player {
  display: block;
  width: 100%;
  margin-bottom: var(--mbc-space-sm);
}

.sermon-audio__facts {
  margin: 0 0 var(--mbc-space-md);
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-table);
  overflow-wrap: anywhere;
}
</style>
