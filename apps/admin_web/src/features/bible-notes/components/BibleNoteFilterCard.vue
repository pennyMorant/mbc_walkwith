<script setup lang="ts">
import { computed } from "vue";

import { bibleBooks } from "@/core/i18n/bible_books";
import { useI18n } from "@/core/i18n/i18n";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
import AdminShownCount from "@/core/ui/AdminShownCount.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";

import { bibleNoteLabelItems } from "../bible_note_presenters";
import type { BibleNoteFilterForm } from "../bible_note_workspace_models";

const filters = defineModel<BibleNoteFilterForm>({ required: true });
defineProps<{
  filterState: AdminFilterBarState;
  shownCount: number;
  hasMore: boolean;
}>();

const { locale, t } = useI18n();
const books = computed(() => bibleBooks(locale.value));
const bookItems = computed(() => [
  { title: t("common.all"), value: "" },
  ...books.value.map((book) => ({ title: book.name, value: book.id }))
]);
const chapterItems = computed(() => {
  const book = books.value.find(({ id }) => id === filters.value.bookId);
  if (!book) return [];
  return [
    { title: t("common.all"), value: 0 },
    ...Array.from({ length: book.chapters }, (_, index) => ({
      title: String(index + 1),
      value: index + 1
    }))
  ];
});
</script>

<template>
  <AdminFilterBar :state="filterState">
    <template #search>
      <v-text-field
        v-model="filters.query"
        :placeholder="t('Search')"
        :aria-label="t('Search')"
        prepend-inner-icon="mdi-magnify"
        density="compact"
        variant="outlined"
        hide-details
      />
    </template>
    <AdminFilterSelect
      v-model="filters.bookId"
      picker
      :label="t('bible.book')"
      :items="bookItems"
      :no-data-text="t('filters.noMatches')"
    />
    <AdminFilterSelect
      v-if="chapterItems.length"
      v-model="filters.chapter"
      :set="filters.chapter > 0"
      :label="t('bible.chapter')"
      :items="chapterItems"
    />
    <AdminFilterSelect
      v-model="filters.status"
      :label="t('Status')"
      :items="bibleNoteLabelItems(t, 'status', ['', 'published', 'hidden', 'deleted'])"
    />
    <AdminFilterSelect
      v-model="filters.authorType"
      :label="t('bibleNotes.column.author')"
      :items="bibleNoteLabelItems(t, 'authorType', ['', 'member', 'external'])"
    />
    <template #meta>
      <AdminShownCount :count="shownCount" :more="hasMore" />
    </template>
  </AdminFilterBar>
</template>
