<script setup lang="ts">
import { useI18n } from "@/core/i18n/i18n";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterText from "@/core/ui/AdminFilterText.vue";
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

const { t } = useI18n();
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
    <AdminFilterText
      v-model="filters.verseId"
      :label="t('Verse ID')"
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
