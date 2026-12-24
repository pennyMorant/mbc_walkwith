<script setup lang="ts">
import { formatApiErrorMessage } from "@/core/api/api_errors";
import { useI18n } from "@/core/i18n/i18n";
import { sermonTranscriptSourceLine } from "../sermon_presenters";

type SermonTranscriptForm = {
  transcriptText: string;
  transcriptSource: string;
  reviewMarkdown: string;
};

defineProps<{
  editForm: SermonTranscriptForm;
  importPending: boolean;
  importError: unknown;
}>();

const selectedTranscriptFile = defineModel<File | File[] | null>({
  required: true
});

const emit = defineEmits<{
  importTranscriptFile: [value: File | File[] | null];
}>();

const { t } = useI18n();
</script>

<template>
  <div>
    <v-file-input
      v-model="selectedTranscriptFile"
      accept=".txt,.md,text/plain,text/markdown"
      :label="t('Import transcript file')"
      density="comfortable"
      variant="outlined"
      prepend-icon="mdi-file-document-outline"
      :loading="importPending"
      @update:model-value="emit('importTranscriptFile', $event)"
    />
    <v-alert v-if="importError" type="error" variant="tonal" class="mb-4">
      {{ formatApiErrorMessage(importError, t) }}
    </v-alert>
    <!-- The source is written for the admin (by hand, or the imported
         file's name), so it reads as a line, not a field holding a code. -->
    <div
      v-if="editForm.transcriptSource.trim()"
      class="text-caption text-medium-emphasis mb-3"
    >
      {{ sermonTranscriptSourceLine(t, editForm.transcriptSource) }}
    </div>
    <v-textarea
      v-model="editForm.transcriptText"
      :label="t('Transcript')"
      rows="14"
      density="comfortable"
      variant="outlined"
    />
    <v-textarea
      v-model="editForm.reviewMarkdown"
      :label="t('Review notes')"
      rows="6"
      density="comfortable"
      variant="outlined"
    />
  </div>
</template>
