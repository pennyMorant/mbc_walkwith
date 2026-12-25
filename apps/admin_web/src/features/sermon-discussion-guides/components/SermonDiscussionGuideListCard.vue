<script setup lang="ts">
import type { SermonDiscussionGuide } from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminLoadMore from "@/core/ui/AdminLoadMore.vue";
import AdminRefreshAlert from "@/core/ui/AdminRefreshAlert.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";

import { discussionGuideLabel, guideSermonName, guideStatusTone } from "../sermon_discussion_guide_presenters";

defineProps<{
  hasMore: boolean;
  loadingMore: boolean;
  guides: SermonDiscussionGuide[];
  selectedGuideId: string | null;
  pending: boolean;
  fetching: boolean;
  errorMessage: string;
  refreshErrorMessage: string;
  sermonNames: ReadonlyMap<string, string>;
}>();
defineEmits<{ loadMore: []; retry: []; select: [guide: SermonDiscussionGuide] }>();
const { t } = useI18n();
</script>

<template>
  <!-- The rows under the page's guide filter bar, inside one list card. -->
  <div>
    <AdminRefreshAlert
      class="ma-4 mb-0"
      :message="refreshErrorMessage"
      :retry-label="t('common.refresh')"
      @retry="$emit('retry')"
    />
    <AdminDataState
      :pending="(pending || fetching) && guides.length === 0"
      :error-message="guides.length === 0 ? errorMessage : ''"
      :empty="!fetching && !errorMessage && guides.length === 0"
      :empty-title="t('No discussion guides match the current filters.')"
      empty-icon="mdi-forum-outline"
      :retry-label="t('common.refresh')"
      @retry="$emit('retry')"
    >
      <v-progress-linear
        v-if="fetching && guides.length > 0"
        color="primary"
        indeterminate
      />
      <div class="guide-list">
        <button
          v-for="guide in guides"
          :key="guide.id"
          type="button"
          class="guide-list__row"
          :class="{ 'guide-list__row--active': selectedGuideId === guide.id }"
          :aria-current="selectedGuideId === guide.id ? 'true' : undefined"
          @click="$emit('select', guide)"
        >
          <span class="guide-list__title">{{ guide.title }}</span>
          <span class="guide-list__meta">{{ guideSermonName(guide.sermonId, sermonNames) }}</span>
          <span class="guide-list__tags">
            <AdminStatusBadge :label="discussionGuideLabel(t, 'status', guide.status)" :tone="guideStatusTone(guide.status)" />
            <v-chip size="x-small" variant="tonal">
              {{ discussionGuideLabel(t, 'audience', guide.audienceType) }}
            </v-chip>
            <span class="guide-list__meta admin-tabular">
              {{ guide.questions.length }} {{ t("questions") }}
            </span>
          </span>
        </button>
      </div>
    </AdminDataState>
    <AdminLoadMore
      :more="hasMore"
      :loading="loadingMore"
      @load="$emit('loadMore')"
    />
  </div>
</template>

<style scoped>
/* Rows between hairlines; the chosen guide carries the accent's soft colour. */
.guide-list__row {
  display: flex;
  width: 100%;
  min-width: 0;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--mbc-space-xs);
  padding: var(--mbc-space-md) var(--mbc-space-lg);
  border: 0;
  border-bottom: 1px solid var(--mbc-line);
  color: inherit;
  background: transparent;
  text-align: start;
  font: inherit;
  cursor: pointer;
  transition: background-color var(--mbc-duration-fast) var(--mbc-ease-standard);
}

.guide-list__row:last-child {
  border-bottom: 0;
}

.guide-list__row:focus-visible {
  outline: 2px solid var(--mbc-accent);
  outline-offset: -2px;
}

.guide-list__row--active {
  background: var(--mbc-accent-soft);
}

.guide-list__title {
  max-width: 100%;
  overflow-wrap: anywhere;
  font-size: var(--mbc-size-table);
  line-height: var(--mbc-leading-table);
  font-weight: 500;
}

.guide-list__meta {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
}

.guide-list__tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--mbc-space-sm);
  margin-top: 2px;
}

@media (hover: hover) {
  .guide-list__row:not(.guide-list__row--active):hover {
    background: var(--mbc-surface-hover);
  }
}
</style>
