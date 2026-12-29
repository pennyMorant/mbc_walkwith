<script setup lang="ts">
import type { ReadingPlanDayRequest, ScriptureReference } from "@mbc/api-contracts";
import { computed } from "vue";

import { bibleBooks } from "@/core/i18n/bible_books";
import { lastVerseOf } from "@/core/i18n/bible_chapter_verses";
import { useI18n } from "@/core/i18n/i18n";

import { chaptersIn, wholeChapter } from "../reading_plan_schedule";

/** One day changed by hand: what is read, and a title when it needs one. */
const props = defineProps<{ day: ReadingPlanDayRequest }>();
defineEmits<{ done: [] }>();

const { locale, t } = useI18n();
const bookItems = computed(() =>
  bibleBooks(locale.value).map((book) => ({ title: book.name, value: book.id }))
);

function countTo(last: number, first = 1) {
  return Array.from({ length: last - first + 1 }, (_, index) => first + index);
}

function choose(passage: ScriptureReference, bookId: string, chapter: number) {
  Object.assign(passage, wholeChapter(bookId, chapter));
}

function start(passage: ScriptureReference, verse: number) {
  passage.startVerse = verse;
  if (passage.endVerse < verse) {
    passage.endVerse = lastVerseOf(passage.bookId, passage.chapter);
  }
}

function add() {
  const last = props.day.references.at(-1)!;
  props.day.references.push(
    wholeChapter(
      last.bookId,
      Math.min(last.chapter + 1, chaptersIn(last.bookId))
    )
  );
}
</script>

<template>
  <div class="plan-day">
    <div v-for="(passage, index) in day.references" :key="index" class="plan-day__passage">
      <v-autocomplete
        :model-value="passage.bookId"
        :label="t('bible.book')"
        :items="bookItems"
        :no-data-text="t('filters.noMatches')"
        auto-select-first
        density="compact"
        hide-details
        variant="outlined"
        @update:model-value="$event && choose(passage, $event, 1)"
      />
      <v-select
        :model-value="passage.chapter"
        :label="t('bible.chapter')"
        :items="countTo(chaptersIn(passage.bookId))"
        density="compact"
        hide-details
        variant="outlined"
        @update:model-value="choose(passage, passage.bookId, $event)"
      />
      <v-select
        :model-value="passage.startVerse"
        :label="t('Start verse')"
        :items="countTo(lastVerseOf(passage.bookId, passage.chapter))"
        density="compact"
        hide-details
        variant="outlined"
        @update:model-value="start(passage, $event)"
      />
      <v-select
        v-model="passage.endVerse"
        :label="t('End verse')"
        :items="countTo(lastVerseOf(passage.bookId, passage.chapter), passage.startVerse)"
        density="compact"
        hide-details
        variant="outlined"
      />
      <v-btn
        icon="mdi-close"
        variant="text"
        size="small"
        :aria-label="t('readingPlans.removePassage')"
        :disabled="day.references.length === 1"
        @click="day.references.splice(index, 1)"
      />
    </div>
    <v-text-field
      v-model="day.title"
      :label="t('Day title')"
      density="compact"
      hide-details
      variant="outlined"
    />
    <div class="d-flex justify-space-between">
      <v-btn
        variant="text"
        prepend-icon="mdi-plus"
        :disabled="day.references.length >= 12"
        @click="add"
      >
        {{ t("readingPlans.addPassage") }}
      </v-btn>
      <v-btn variant="tonal" @click="$emit('done')">{{ t("readingPlans.dayDone") }}</v-btn>
    </div>
  </div>
</template>

<style scoped>
.plan-day {
  display: grid;
  gap: var(--mbc-space-md);
  padding: var(--mbc-space-md);
  border-radius: var(--mbc-radius-md);
  background: var(--mbc-surface-subtle);
}

.plan-day__passage {
  display: grid;
  grid-template-columns: minmax(0, 2fr) repeat(3, minmax(0, 1fr)) auto;
  align-items: center;
  gap: var(--mbc-space-sm);
}

@media (max-width: 767px) {
  .plan-day__passage {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .plan-day__passage > :first-child {
    grid-column: 1 / -1;
  }
}
</style>
