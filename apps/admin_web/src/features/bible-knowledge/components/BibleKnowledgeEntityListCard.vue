<script setup lang="ts">
import type { BibleKnowledgeEntity } from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminFilterBar from "@/core/ui/AdminFilterBar.vue";
import AdminFilterSelect from "@/core/ui/AdminFilterSelect.vue";
import AdminLoadMore from "@/core/ui/AdminLoadMore.vue";
import AdminRetryAlert from "@/core/ui/AdminRetryAlert.vue";
import AdminTableActionRow from "@/core/ui/AdminTableActionRow.vue";
import AdminMobileRecord from "@/core/ui/AdminMobileRecord.vue";
import AdminResponsiveTable from "@/core/ui/AdminResponsiveTable.vue";
import AdminShownCount from "@/core/ui/AdminShownCount.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";

import {
  bibleKnowledgeLabel,
  bibleKnowledgeLabelItems,
  bibleKnowledgeStatusTone
} from "../bible_knowledge_presenters";
import type { BibleKnowledgeFilterForm } from "../bible_knowledge_workspace_models";

const filters = defineModel<BibleKnowledgeFilterForm>({ required: true });
defineProps<{
  hasMore: boolean;
  loadingMore: boolean;
  entities: BibleKnowledgeEntity[];
  isPending: boolean;
  isFetching: boolean;
  errorMessage: string;
  refreshErrorMessage: string;
  filterState: AdminFilterBarState;
}>();
defineEmits<{
  loadMore: [];
  openEntity: [entity: BibleKnowledgeEntity];
  retry: [];
}>();

const { localeOptions, t } = useI18n();
</script>

<template>
  <v-card class="mt-6">
    <AdminFilterBar class="pa-4" :state="filterState">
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
        v-model="filters.type"
        :label="t('Type')"
        :items="bibleKnowledgeLabelItems(t, 'type', ['', 'person', 'place'])"
      />
      <AdminFilterSelect
        v-model="filters.status"
        :label="t('Status')"
        :items="bibleKnowledgeLabelItems(t, 'status', ['', 'draft', 'processing', 'needs_review', 'published', 'archived', 'failed'])"
      />
      <!-- Translation and locale scope the list; only a change from the default reads as set. -->
      <AdminFilterSelect
        v-model="filters.translationId"
        :label="t('Translation')"
        :items="bibleKnowledgeLabelItems(t, 'translation', ['web', 'cuvs', 'cuvt'])"
        :set="filters.translationId !== 'web'"
      />
      <AdminFilterSelect
        v-model="filters.locale"
        :label="t('Locale')"
        :items="localeOptions"
        :set="filters.locale !== 'en'"
      />
      <template #meta>
        <AdminShownCount :count="entities.length" :more="hasMore" />
      </template>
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
                <th class="text-end">{{ t("Aliases") }}</th>
              </tr>
            </thead>
            <tbody>
              <AdminTableActionRow
                v-for="entity in entities"
                :key="`${entity.translationId}:${entity.locale}:${entity.id}`"
                @activate="$emit('openEntity', entity)"
              >
                <td class="font-weight-medium">{{ entity.name }}</td>
                <td class="text-no-wrap">{{ bibleKnowledgeLabel(t, "type", entity.type) }}</td>
                <td>
                  <span v-if="entity.category">{{ entity.category }}</span>
                  <span v-else class="knowledge-list__empty">—</span>
                </td>
                <td>
                  <AdminStatusBadge
                    :label="bibleKnowledgeLabel(t, 'status', entity.status)"
                    :tone="bibleKnowledgeStatusTone(entity.status)"
                  />
                </td>
                <td class="admin-num">{{ entity.aliases.length }}</td>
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
                <div>
                  <AdminStatusBadge
                    :label="bibleKnowledgeLabel(t, 'status', entity.status)"
                    :tone="bibleKnowledgeStatusTone(entity.status)"
                  />
                </div>
              </template>
            </AdminMobileRecord>
          </div>
        </template>
      </AdminResponsiveTable>
    </AdminDataState>
    <AdminLoadMore
      :more="hasMore"
      :loading="loadingMore"
      @load="$emit('loadMore')"
    />
  </v-card>
</template>

<style scoped>
.knowledge-list__empty {
  color: var(--mbc-text-3);
}
</style>
