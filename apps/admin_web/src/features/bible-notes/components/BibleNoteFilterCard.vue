<script setup lang="ts">
import { useI18n } from "@/core/i18n/i18n";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminShownCount from "@/core/ui/AdminShownCount.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";

import { bibleNoteLabelItems } from "../bible_note_presenters";
import type { BibleNoteFilterForm } from "../bible_note_workspace_models";

const filters = defineModel<BibleNoteFilterForm>({ required: true });
defineProps<{ filterState: AdminFilterBarState; shownCount: number }>();

const { t } = useI18n();
</script>

<template>
  <AdminFilterBar class="pa-5" :state="filterState">
    <template #search>
      <v-text-field
        v-model="filters.query"
        :label="t('Search')"
        prepend-inner-icon="mdi-magnify"
        density="compact"
        variant="outlined"
        hide-details
      />
    </template>
    <v-text-field
      v-model="filters.verseId"
      class="admin-filter-control"
      :label="t('Verse ID')"
      density="compact"
      variant="outlined"
      hide-details
    />
    <v-select
      v-model="filters.status"
      class="admin-filter-control"
      :label="t('Status')"
      :items="bibleNoteLabelItems(t, 'status', ['', 'published', 'hidden', 'deleted'])"
      density="compact"
      variant="outlined"
      hide-details
    />
    <v-select
      v-model="filters.authorType"
      class="admin-filter-control"
      :label="t('bibleNotes.column.author')"
      :items="bibleNoteLabelItems(t, 'authorType', ['', 'member', 'external'])"
      density="compact"
      variant="outlined"
      hide-details
    />
    <template #meta>
      <AdminShownCount :count="shownCount" />
    </template>
  </AdminFilterBar>
</template>
