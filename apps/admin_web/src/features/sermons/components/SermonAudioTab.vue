<script setup lang="ts">
import type { Sermon } from "@mbc/api-contracts";

import { formatAdminDateTime } from "@/core/i18n/date_time";
import { useI18n } from "@/core/i18n/i18n";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import { formatSermonFileSize } from "../sermon_pipeline";
import {
  sermonAudioFormat,
  sermonAudioStatusTone,
  sermonLabel
} from "../sermon_presenters";

defineProps<{
  sermon: Sermon;
  audioPlaybackUrl: string | null;
  pendingAudioValidation: string | null;
  pendingAudioFile: File | null;
  canUpdateSermons: boolean;
  canUploadAudio: boolean;
  canDeleteAudio: boolean;
  canLoadAudioPreview: boolean;
  loadPreviewLoading: boolean;
  deleteAudioLoading: boolean;
  uploadAudioLoading: boolean;
  errorMessage: string;
}>();

const selectedAudioFile = defineModel<File | File[] | null>({
  required: true
});

const emit = defineEmits<{
  loadPreview: [];
  deleteAudio: [];
  uploadAudio: [];
}>();

const { locale, t } = useI18n();
</script>

<template>
  <div>
    <v-alert
      v-if="errorMessage"
      type="error"
      variant="tonal"
      class="mb-4"
    >
      {{ errorMessage }}
    </v-alert>
    <v-card variant="outlined" class="pa-4 mb-4">
      <div
        class="d-flex flex-column flex-sm-row align-start align-sm-center justify-space-between ga-4 mb-3"
      >
        <div class="text-subtitle-2">
          {{ t("Audio file") }}
        </div>
        <AdminStatusBadge
          :label="sermonLabel(t, 'audio', sermon.audio.status)"
          :tone="sermonAudioStatusTone(sermon.audio.status)"
        />
      </div>

      <div v-if="sermon.audio.status === 'ready'">
        <v-list density="compact" class="pa-0">
          <v-list-item v-if="sermon.audio.fileName" :title="t('File')">
            <template #subtitle>
              {{ sermon.audio.fileName }}
            </template>
          </v-list-item>
          <v-list-item v-if="sermon.audio.mimeType" :title="t('Type')">
            <template #subtitle>
              {{ sermonAudioFormat(sermon.audio.mimeType) }}
            </template>
          </v-list-item>
          <v-list-item :title="t('Size')">
            <template #subtitle>
              {{ formatSermonFileSize(sermon.audio.sizeBytes) }}
            </template>
          </v-list-item>
          <v-list-item v-if="sermon.audio.uploadedAt" :title="t('Uploaded')">
            <template #subtitle>
              {{ formatAdminDateTime(sermon.audio.uploadedAt, locale) }}
            </template>
          </v-list-item>
        </v-list>

        <audio
          v-if="audioPlaybackUrl"
          class="w-100 mt-3"
          :src="audioPlaybackUrl"
          controls
        />
        <div class="d-flex ga-2 mt-3">
          <v-btn
            variant="outlined"
            :loading="loadPreviewLoading"
            :disabled="!canLoadAudioPreview"
            @click="emit('loadPreview')"
          >
            {{ t("Load preview") }}
          </v-btn>
          <v-btn
            color="error"
            variant="text"
            :loading="deleteAudioLoading"
            :disabled="!canUpdateSermons || !canDeleteAudio"
            @click="emit('deleteAudio')"
          >
            {{ t("Delete audio") }}
          </v-btn>
        </div>
      </div>
      <v-alert v-else type="info" variant="tonal">
        {{ t("No audio uploaded.") }}
      </v-alert>
    </v-card>

    <v-file-input
      v-model="selectedAudioFile"
      accept="audio/mpeg,audio/mp4,audio/aac,audio/wav,audio/x-m4a,audio/x-wav"
      :label="t('Audio file')"
      density="comfortable"
      variant="outlined"
      prepend-icon="mdi-music-note"
    />
    <v-alert
      v-if="pendingAudioValidation"
      type="error"
      variant="tonal"
      class="mb-3"
    >
      {{ pendingAudioValidation }}
    </v-alert>
    <div
      v-else-if="pendingAudioFile"
      class="text-caption text-medium-emphasis mb-3"
    >
      {{ t("Selected audio") }}:
      {{ pendingAudioFile.name }} ·
      {{ sermonAudioFormat(pendingAudioFile.type) || t("unknown type") }} ·
      {{ formatSermonFileSize(pendingAudioFile.size) }}
    </div>
    <div v-else class="text-caption text-medium-emphasis mb-3">
      {{ t("sermons.audioUploadHelp") }}
    </div>
    <div class="d-flex justify-end">
      <!-- Tonal: the drawer's filled action is Save changes, below every tab. -->
      <v-btn
        color="primary"
        variant="tonal"
        prepend-icon="mdi-upload"
        :loading="uploadAudioLoading"
        :disabled="!canUploadAudio"
        @click="emit('uploadAudio')"
      >
        {{ t("Upload audio") }}
      </v-btn>
    </div>
  </div>
</template>
