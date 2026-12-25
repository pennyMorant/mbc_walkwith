<script setup lang="ts">
import AdminLoadMore from "@/core/ui/AdminLoadMore.vue";
import AdminPageHeader from "@/core/ui/AdminPageHeader.vue";
import AdminRefreshButton from "@/core/ui/AdminRefreshButton.vue";
import AdminResponsiveDrawer from "@/core/ui/AdminResponsiveDrawer.vue";

import BibleNoteFilterCard from "../components/BibleNoteFilterCard.vue";
import BibleNoteModerationDrawer from "../components/BibleNoteModerationDrawer.vue";
import BibleNoteResults from "../components/BibleNoteResults.vue";
import { useBibleNotesPage } from "../composables/use_bible_notes_page";

const {
  filterState,
  canModerate,
  commandErrorMessage,
  drawer,
  filters,
  form,
  hideSelectedNote,
  hiding,
  initialErrorMessage,
  notePages,
  notes,
  notesQuery,
  openNote,
  refreshErrorMessage,
  restoreSelectedNote,
  restoring,
  selectedNote,
  t
} = useBibleNotesPage();
</script>

<template>
  <div>
    <AdminPageHeader :title="t('nav.bibleNotes')" :subtitle="t('bibleNotes.pageSubtitle')">
      <template #actions>
        <AdminRefreshButton
          :label="t('common.refresh')"
          :loading="notesQuery.isFetching.value"
          @refresh="notesQuery.refetch()"
        />
      </template>
    </AdminPageHeader>

    <v-card class="mt-6">
      <BibleNoteFilterCard
        v-model="filters"
        class="pa-4"
        :filter-state="filterState"
        :shown-count="notes.length"
        :has-more="notePages.hasMore.value"
      />
      <v-divider />
      <BibleNoteResults
        :notes="notes"
        :pending="notesQuery.isPending.value"
        :fetching="notesQuery.isFetching.value"
        :error-message="initialErrorMessage"
        :refresh-error-message="refreshErrorMessage"
        @open="openNote"
        @retry="notesQuery.refetch()"
      />
      <AdminLoadMore
        :more="notePages.hasMore.value"
        :loading="notePages.loadingMore.value"
        @load="notePages.loadMore"
      />
    </v-card>

    <AdminResponsiveDrawer v-model="drawer" :desktop-width="520">
      <BibleNoteModerationDrawer
        v-if="selectedNote"
        v-model="form"
        :note="selectedNote"
        :can-moderate="canModerate"
        :hiding="hiding"
        :restoring="restoring"
        :error-message="commandErrorMessage"
        @close="drawer = false"
        @hide="hideSelectedNote"
        @restore="restoreSelectedNote"
      />
    </AdminResponsiveDrawer>
  </div>
</template>
