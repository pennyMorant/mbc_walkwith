<script setup lang="ts">
import AdminPageHeader from "@/core/ui/AdminPageHeader.vue";
import AdminRefreshButton from "@/core/ui/AdminRefreshButton.vue";
import AdminResponsiveDrawer from "@/core/ui/AdminResponsiveDrawer.vue";

import BibleNoteFilterCard from "../components/BibleNoteFilterCard.vue";
import BibleNoteModerationDrawer from "../components/BibleNoteModerationDrawer.vue";
import BibleNoteResults from "../components/BibleNoteResults.vue";
import { useBibleNotesPage } from "../composables/use_bible_notes_page";

const {
  filterState,
  bibleNoteStatusColor,
  canModerate,
  commandErrorMessage,
  drawer,
  filters,
  form,
  hideSelectedNote,
  hiding,
  initialErrorMessage,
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
        :filter-state="filterState"
        :shown-count="notes.length"
      />
      <v-divider />
      <BibleNoteResults
        :notes="notes"
        :pending="notesQuery.isPending.value"
        :fetching="notesQuery.isFetching.value"
        :error-message="initialErrorMessage"
        :refresh-error-message="refreshErrorMessage"
        :status-color="bibleNoteStatusColor"
        @open="openNote"
        @retry="notesQuery.refetch()"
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
        :status-color="bibleNoteStatusColor"
        @close="drawer = false"
        @hide="hideSelectedNote"
        @restore="restoreSelectedNote"
      />
    </AdminResponsiveDrawer>
  </div>
</template>
