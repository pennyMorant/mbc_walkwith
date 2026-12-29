<script setup lang="ts">
import type { AdminBibleVerseNote } from "@mbc/api-contracts";

import { bibleVerseName } from "@/core/i18n/bible_books";
import { formatAdminDate } from "@/core/i18n/date_time";
import { useI18n } from "@/core/i18n/i18n";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminMobileRecord from "@/core/ui/AdminMobileRecord.vue";
import AdminRetryAlert from "@/core/ui/AdminRetryAlert.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import AdminTableActionRow from "@/core/ui/AdminTableActionRow.vue";
import { emptyListText } from "@/core/ui/empty_list_text";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";

import { bibleNoteLabel, bibleNoteStatusTone } from "../bible_note_presenters";

defineProps<{
  filterState: AdminFilterBarState;
  notes: AdminBibleVerseNote[];
  pending: boolean;
  fetching: boolean;
  errorMessage: string;
  refreshErrorMessage: string;
}>();
defineEmits<{ open: [note: AdminBibleVerseNote]; retry: [] }>();

const { locale, t } = useI18n();
</script>

<template>
  <AdminDataState
    :pending="(pending || fetching) && notes.length === 0"
    :error-message="notes.length === 0 ? errorMessage : ''"
    :empty="!fetching && !errorMessage && !refreshErrorMessage && notes.length === 0"
    :empty-title="emptyListText(t, filterState, 'bibleNotes.empty', 'empty.bibleNotes')"
    empty-icon="mdi-note-off-outline"
    :retry-label="t('common.refresh')"
    @retry="$emit('retry')"
  >
    <v-progress-linear
      v-if="fetching && notes.length > 0"
      indeterminate
      color="primary"
    />
    <AdminRetryAlert
      :message="refreshErrorMessage"
      :retry-label="t('common.refresh')"
      class="ma-4"
      @retry="$emit('retry')"
    />
    <AdminResponsiveTable>
      <template #desktop>
        <v-table hover>
          <thead>
            <tr>
              <th>{{ t("bibleNotes.column.verse") }}</th>
              <th>{{ t("bibleNotes.column.author") }}</th>
              <th>{{ t("bibleNotes.column.content") }}</th>
              <th>{{ t("Status") }}</th>
              <th>{{ t("common.updated") }}</th>
            </tr>
          </thead>
          <tbody>
            <AdminTableActionRow
              v-for="note in notes"
              :key="note.id"
              @activate="$emit('open', note)"
            >
              <td class="font-weight-medium text-no-wrap">{{ bibleVerseName(note, locale) }}</td>
              <td>
                <div>{{ note.authorDisplayName }}</div>
                <div class="bible-note__meta">
                  {{ bibleNoteLabel(t, "authorType", note.authorType) }}
                </div>
              </td>
              <td class="text-truncate note-content">{{ note.content }}</td>
              <td>
                <AdminStatusBadge
                  :label="bibleNoteLabel(t, 'status', note.status)"
                  :tone="bibleNoteStatusTone(note.status)"
                />
              </td>
              <td class="admin-tabular text-no-wrap">{{ formatAdminDate(note.updatedAt, locale) }}</td>
            </AdminTableActionRow>
          </tbody>
        </v-table>
      </template>
      <template #mobile>
        <div>
          <AdminMobileRecord
            v-for="note in notes"
            :key="note.id"
            @activate="$emit('open', note)"
          >
            <strong>{{ bibleVerseName(note, locale) }} · {{ note.authorDisplayName }}</strong>
            <span>{{ bibleNoteLabel(t, "authorType", note.authorType) }} · {{ formatAdminDate(note.updatedAt, locale) }}</span>
            <span class="bible-note-record__content">{{ note.content }}</span>
            <template #trailing>
              <div>
                <AdminStatusBadge
                  :label="bibleNoteLabel(t, 'status', note.status)"
                  :tone="bibleNoteStatusTone(note.status)"
                />
              </div>
            </template>
          </AdminMobileRecord>
        </div>
      </template>
    </AdminResponsiveTable>
  </AdminDataState>
</template>

<style scoped>
.note-content { max-width: 420px; }

.bible-note__meta {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
}

.admin-mobile-record .bible-note-record__content {
  color: var(--mbc-text);
  font-size: var(--mbc-size-caption);
}
</style>
