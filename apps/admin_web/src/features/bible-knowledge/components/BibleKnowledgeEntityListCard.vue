<script setup lang="ts">
import type { BibleKnowledgeEntity } from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminRetryAlert from "@/core/ui/AdminRetryAlert.vue";
import AdminTableActionRow from "@/core/ui/AdminTableActionRow.vue";
import AdminMobileRecord from "@/core/ui/AdminMobileRecord.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";

import {
  bibleKnowledgeLabel,
  bibleKnowledgeLabelItems
} from "../bible_knowledge_presenters";
import type { BibleKnowledgeFilterForm } from "../bible_knowledge_workspace_models";

const filters = defineModel<BibleKnowledgeFilterForm>({ required: true });
defineProps<{
  entities: BibleKnowledgeEntity[];
  isPending: boolean;
  isFetching: boolean;
  errorMessage: string;
  refreshErrorMessage: string;
  filterState: AdminFilterBarState;
}>();
defineEmits<{
  openEntity: [entity: BibleKnowledgeEntity];
  retry: [];
}>();

const { localeOptions, t } = useI18n();
</script>

<template>
  <v-card class="mt-6">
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
      <v-select
        v-model="filters.type"
        class="admin-filter-control"
        :label="t('Type')"
        :items="bibleKnowledgeLabelItems(t, 'type', ['', 'person', 'place'])"
        density="compact"
        variant="outlined"
        hide-details
      />
      <v-select
        v-model="filters.status"
        class="admin-filter-control"
        :label="t('Status')"
        :items="bibleKnowledgeLabelItems(t, 'status', ['', 'draft', 'processing', 'needs_review', 'published', 'archived', 'failed'])"
        density="compact"
        variant="outlined"
        hide-details
      />
      <v-select
        v-model="filters.translationId"
        class="admin-filter-control"
        :label="t('Translation')"
        :items="bibleKnowledgeLabelItems(t, 'translation', ['web', 'cuvs', 'cuvt'])"
        density="compact"
        variant="outlined"
        hide-details
      />
      <v-select
        v-model="filters.locale"
        class="admin-filter-control"
        :label="t('Locale')"
        :items="localeOptions"
        density="compact"
        variant="outlined"
        hide-details
      />
    </AdminFilterBar>
    <v-divider />

    <AdminDataState
      :pending="(isPending || isFetching) && entities.length === 0"
      :error-message="entities.length === 0 ? errorMessage : ''"
      :empty="!isFetching && !errorMessage && !refreshErrorMessage && entities.length === 0"
      :empty-title="t('nav.searchEmpty')"
      empty-icon="mdi-book-search-outline"
      :retry-label="t('common.refresh')"
      @retry="$emit('retry')"
    >
      <v-progress-linear
        v-if="isFetching && entities.length > 0"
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
            <th>{{ t("Name") }}</th>
            <th>{{ t("Type") }}</th>
            <th>{{ t("Category") }}</th>
            <th>{{ t("Status") }}</th>
            <th>{{ t("Aliases") }}</th>
          </tr>
        </thead>
        <tbody>
          <AdminTableActionRow
            v-for="entity in entities"
            :key="`${entity.translationId}:${entity.locale}:${entity.id}`"
            @activate="$emit('openEntity', entity)"
          >
            <td class="font-weight-bold">{{ entity.name }}</td>
            <td>{{ bibleKnowledgeLabel(t, "type", entity.type) }}</td>
            <td>{{ entity.category }}</td>
            <td>
              <v-chip size="small">{{ bibleKnowledgeLabel(t, "status", entity.status) }}</v-chip>
            </td>
            <td>{{ entity.aliases.length }}</td>
          </AdminTableActionRow>
        </tbody>
      </v-table>
        </template>
        <template #mobile>
      <div>
        <AdminMobileRecord
          v-for="entity in entities"
          :key="`${entity.translationId}:${entity.locale}:${entity.id}`"
          @activate="$emit('openEntity', entity)"
        >
          <strong>{{ entity.name }}</strong>
          <span>{{ bibleKnowledgeLabel(t, "type", entity.type) }} · {{ entity.category }}</span>
          <span>{{ t("Aliases") }}: {{ entity.aliases.length }}</span>
          <template #trailing>
            <v-chip size="small">{{ bibleKnowledgeLabel(t, "status", entity.status) }}</v-chip>
          </template>
        </AdminMobileRecord>
      </div>
        </template>
      </AdminResponsiveTable>
    </AdminDataState>
  </v-card>
</template>
