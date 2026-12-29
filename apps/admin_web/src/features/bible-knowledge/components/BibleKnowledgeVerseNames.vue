<script setup lang="ts">
import { useI18n } from "@/core/i18n/i18n";
import AdminVersePicker from "@/core/ui/AdminVersePicker.vue";

import {
  bibleKnowledgeVerseNamesProblems,
  type BibleKnowledgeVerseNames
} from "../bible_knowledge_workspace_models";

// The names that mean the entry in one verse alone, a row for each verse.
const rows = defineModel<BibleKnowledgeVerseNames[]>({ required: true });
/** Whether Save was pressed with a row unfinished. */
const props = defineProps<{ checked: boolean }>();
const { t } = useI18n();

function errorsOf(row: BibleKnowledgeVerseNames, field: "verseId" | "names") {
  const problem = props.checked ? bibleKnowledgeVerseNamesProblems(row, t)[field] : null;
  return problem ? [problem] : [];
}
</script>

<template>
  <div>
    <div class="verse-names__title">{{ t("bibleKnowledge.verseNames") }}</div>
    <p class="verse-names__help">{{ t("bibleKnowledge.verseNamesHelp") }}</p>
    <div v-for="(row, index) in rows" :key="index" class="verse-names__row">
      <div class="verse-names__fields">
        <AdminVersePicker v-model="row.verseId" :error-messages="errorsOf(row, 'verseId')" />
        <v-text-field
          v-model="row.names"
          :label="t('bibleKnowledge.verseNamesField')"
          :error-messages="errorsOf(row, 'names')"
          density="compact"
          variant="outlined"
          hide-details="auto"
        />
      </div>
      <v-btn
        icon="mdi-delete-outline"
        size="small"
        variant="text"
        class="text-medium-emphasis"
        :aria-label="t('bibleKnowledge.removeVerse')"
        :title="t('bibleKnowledge.removeVerse')"
        @click="rows.splice(index, 1)"
      />
    </div>
    <v-btn
      size="small"
      variant="outlined"
      prepend-icon="mdi-plus"
      @click="rows.push({ verseId: '', names: '' })"
    >
      {{ t("bibleKnowledge.addVerse") }}
    </v-btn>
  </div>
</template>

<style scoped>
.verse-names__title {
  font-size: var(--mbc-size-table);
  font-weight: 500;
}

.verse-names__help {
  margin: var(--mbc-space-xs) 0 var(--mbc-space-md);
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
}

.verse-names__row {
  display: flex;
  gap: var(--mbc-space-sm);
  margin-bottom: var(--mbc-space-md);
  padding: var(--mbc-space-md);
  border-radius: var(--mbc-radius-md);
  background: var(--mbc-surface-subtle);
}

.verse-names__fields {
  flex: 1;
  min-width: 0;
}
</style>
