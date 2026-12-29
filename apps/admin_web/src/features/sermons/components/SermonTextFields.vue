<script setup lang="ts">
import { ref } from "vue";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import { useI18n } from "@/core/i18n/i18n";
import AdminSection from "@/core/ui/AdminSection.vue";

import { sermonTextAccept } from "../sermon_files";

/** The whole sermon in words, shown to everyone, and notes shown to none. */
defineProps<{
  form: { transcriptText: string; reviewMarkdown: string };
  importPending: boolean;
  importError: unknown;
}>();

const emit = defineEmits<{ importFile: [file: File | null] }>();

const { t } = useI18n();
const picker = ref<HTMLInputElement | null>(null);

function chosen(event: Event) {
  const input = event.target as HTMLInputElement;
  emit("importFile", input.files?.[0] ?? null);
  // The same file can be chosen again after it was changed.
  input.value = "";
}
</script>

<template>
  <div>
    <AdminSection
      :level="3"
      :title="t('sermonField.fullText')"
      :description="t('sermons.fullTextHelp')"
    >
      <template #actions>
        <v-btn
          size="small"
          variant="outlined"
          prepend-icon="mdi-file-document-outline"
          :loading="importPending"
          @click="picker?.click()"
        >
          {{ t("sermons.importText") }}
        </v-btn>
        <input
          ref="picker"
          type="file"
          hidden
          :accept="sermonTextAccept"
          @change="chosen"
        />
      </template>
      <v-alert v-if="importError" type="error" variant="tonal" class="mb-3">
        {{ formatApiErrorMessage(importError, t) }}
      </v-alert>
      <v-textarea
        v-model="form.transcriptText"
        :aria-label="t('sermonField.fullText')"
        rows="10"
        density="comfortable"
        variant="outlined"
      />
    </AdminSection>
    <AdminSection
      class="mt-6"
      :level="3"
      :title="t('sermonField.internalNotes')"
      :description="t('sermons.internalNotesHelp')"
    >
      <v-textarea
        v-model="form.reviewMarkdown"
        :aria-label="t('sermonField.internalNotes')"
        rows="2"
        auto-grow
        density="comfortable"
        variant="outlined"
      />
    </AdminSection>
  </div>
</template>
