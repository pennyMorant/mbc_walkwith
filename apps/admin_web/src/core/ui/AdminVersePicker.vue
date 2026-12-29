<script setup lang="ts">
import { computed } from "vue";

import {
  bibleBooks,
  bibleVerseName,
  parseVerseId
} from "@/core/i18n/bible_books";
import { useI18n } from "@/core/i18n/i18n";

// Picks a verse by book, chapter and verse, and holds its id ("rom.8.28").
const model = defineModel<string>({ required: true });
/** The verse's name before and after a change, for the text beside it. */
const emit = defineEmits<{ named: [before: string, after: string] }>();
defineProps<{ errorMessages: string[] }>();
const { locale, t } = useI18n();

const books = computed(() => bibleBooks(locale.value));
const bookItems = computed(() =>
  books.value.map((book) => ({ title: book.name, value: book.id }))
);
const chosen = computed(() => parseVerseId(model.value));
const chapterItems = computed(() => {
  const book = books.value.find(({ id }) => id === chosen.value?.bookId);
  return countTo(book?.chapters ?? 0);
});
// The longest chapter, Psalm 119, has 176 verses.
const verseItems = countTo(176);

function countTo(last: number) {
  return Array.from({ length: last }, (_, index) => index + 1);
}

function choose(part: { bookId?: string; chapter?: number; verse?: number }) {
  const before = chosen.value;
  const after = {
    bookId: before?.bookId ?? "",
    // Another book or chapter starts at its first verse.
    chapter: part.bookId ? 1 : (before?.chapter ?? 1),
    verse: part.bookId || part.chapter ? 1 : (before?.verse ?? 1),
    ...part
  };
  model.value = `${after.bookId}.${after.chapter}.${after.verse}`;
  emit(
    "named",
    before ? bibleVerseName(before, locale.value) : "",
    bibleVerseName(after, locale.value)
  );
}
</script>

<template>
  <v-row dense>
    <v-col cols="12" sm="6">
      <v-autocomplete
        :model-value="chosen?.bookId ?? null"
        :items="bookItems"
        :error-messages="errorMessages"
        :label="t('bible.book')"
        :no-data-text="t('filters.noMatches')"
        density="compact"
        variant="outlined"
        @update:model-value="$event && choose({ bookId: $event })"
      />
    </v-col>
    <v-col cols="6" sm="3">
      <v-autocomplete
        :model-value="chosen?.chapter ?? null"
        :items="chapterItems"
        :label="t('bible.chapter')"
        :no-data-text="t('filters.noMatches')"
        :disabled="!chosen"
        auto-select-first
        density="compact"
        variant="outlined"
        @update:model-value="$event && choose({ chapter: $event })"
      />
    </v-col>
    <v-col cols="6" sm="3">
      <v-autocomplete
        :model-value="chosen?.verse ?? null"
        :items="verseItems"
        :label="t('bible.verse')"
        :no-data-text="t('filters.noMatches')"
        :disabled="!chosen"
        auto-select-first
        density="compact"
        variant="outlined"
        @update:model-value="$event && choose({ verse: $event })"
      />
    </v-col>
  </v-row>
</template>
