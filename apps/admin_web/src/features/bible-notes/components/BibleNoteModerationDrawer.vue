<script setup lang="ts">
import type { AdminBibleVerseNote } from "@mbc/api-contracts";

import { bibleVerseName } from "@/core/i18n/bible_books";
import { useI18n } from "@/core/i18n/i18n";
import AdminDrawerHeader from "@/core/ui/AdminDrawerHeader.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";

import { bibleNoteLabel, bibleNoteStatusTone } from "../bible_note_presenters";
import type { BibleNoteModerationForm } from "../bible_note_workspace_models";

const form = defineModel<BibleNoteModerationForm>({ required: true });
defineProps<{
  note: AdminBibleVerseNote;
  canModerate: boolean;
  hiding: boolean;
  restoring: boolean;
  errorMessage: string;
}>();
defineEmits<{ close: []; hide: []; restore: [] }>();

const { locale, t } = useI18n();
</script>

<template>
  <div class="pa-5">
    <AdminDrawerHeader
      :title="bibleVerseName(note, locale)"
      :subtitle="`${note.authorDisplayName} · ${bibleNoteLabel(t, 'authorType', note.authorType)}`"
      :close-label="t('common.close')"
      @close="$emit('close')"
    >
      <template #meta>
        <AdminStatusBadge
          :label="bibleNoteLabel(t, 'status', note.status)"
          :tone="bibleNoteStatusTone(note.status)"
        />
      </template>
    </AdminDrawerHeader>

    <div class="bible-note-drawer__content mt-5">{{ note.content }}</div>

    <v-textarea
      v-model="form.hiddenReason"
      :disabled="hiding || restoring"
      class="mt-5"
      :label="t('Moderation note')"
      rows="4"
      variant="outlined"
    />

    <v-alert
      v-if="errorMessage"
      class="mt-4"
      type="error"
      variant="tonal"
      density="comfortable"
    >
      {{ errorMessage }}
    </v-alert>

    <div class="d-flex justify-end ga-2 mt-5">
      <v-btn
        v-if="note.status === 'hidden'"
        color="primary"
        :disabled="!canModerate || hiding || restoring"
        :loading="restoring"
        @click="$emit('restore')"
      >
        {{ t("bibleNotes.restore") }}
      </v-btn>
      <v-btn
        v-else-if="note.status === 'published'"
        color="error"
        variant="outlined"
        :disabled="!canModerate || hiding || restoring"
        :loading="hiding"
        @click="$emit('hide')"
      >
        {{ t("Hide") }}
      </v-btn>
    </div>
  </div>
</template>

<style scoped>
.bible-note-drawer__content {
  padding: var(--mbc-space-lg);
  border-radius: var(--mbc-radius-md);
  background: var(--mbc-surface-subtle);
  font-size: var(--mbc-size-body);
  line-height: var(--mbc-leading-body);
  white-space: pre-line;
}
</style>
