<script setup lang="ts">
import type { ReadingPlan } from "@mbc/api-contracts";

import { useI18n } from "@/core/i18n/i18n";
import type { ListPages } from "@/core/query/use_paged_list_query";
import AdminDataState from "@/core/ui/AdminDataState.vue";
import AdminLoadMore from "@/core/ui/AdminLoadMore.vue";
import AdminRefreshAlert from "@/core/ui/AdminRefreshAlert.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";
import { emptyListText } from "@/core/ui/empty_list_text";
import type { AdminFilterBarState } from "@/core/ui/use_admin_filters";
import { readingPlanLabel, readingPlanStatusTone } from "../reading_plan_presenters";

defineProps<{
  filterState: AdminFilterBarState;
  pages: ListPages;
  errorMessage: string;
  fetching: boolean;
  plans: ReadingPlan[];
  refreshErrorMessage: string;
  selectedPlanId: string | null;
  pending: boolean;
}>();
defineEmits<{ retry: []; select: [plan: ReadingPlan] }>();

const { t } = useI18n();
</script>

<template>
  <!-- The rows under the plan filter bar, inside the page's list card. -->
  <div>
    <AdminRefreshAlert
      class="ma-4 mb-0"
      :message="refreshErrorMessage"
      :retry-label="t('common.refresh')"
      @retry="$emit('retry')"
    />
    <AdminDataState
      :pending="pending"
      :error-message="errorMessage"
      :empty="plans.length === 0"
      :empty-title="emptyListText(t, filterState, 'No reading plans match the current filters.', 'empty.readingPlans')"
      empty-icon="mdi-book-open-page-variant-outline"
      :retry-label="t('common.refresh')"
      @retry="$emit('retry')"
    >
      <v-progress-linear v-if="fetching" indeterminate color="primary" />
      <div class="plan-list">
        <button
          v-for="plan in plans"
          :key="plan.id"
          type="button"
          class="plan-list__row"
          :class="{ 'plan-list__row--active': selectedPlanId === plan.id }"
          :aria-current="selectedPlanId === plan.id ? 'true' : undefined"
          @click="$emit('select', plan)"
        >
          <span class="plan-list__title">{{ plan.title }}</span>
          <span v-if="plan.description" class="plan-list__meta plan-list__description">
            {{ plan.description }}
          </span>
          <span class="plan-list__tags">
            <AdminStatusBadge
              :label="readingPlanLabel(t, 'status', plan.status)"
              :tone="readingPlanStatusTone(plan.status)"
            />
            <span class="plan-list__meta">
              {{ readingPlanLabel(t, "visibility", plan.visibility) }} ·
              <span class="admin-tabular">{{ plan.durationDays }}</span> {{ t("days") }}
            </span>
          </span>
        </button>
      </div>
    </AdminDataState>
    <AdminLoadMore :pages="pages" />
  </div>
</template>

<style scoped>
/* Rows between hairlines; the chosen plan carries the accent's soft colour. */
.plan-list__row {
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

.plan-list__row:last-child {
  border-bottom: 0;
}

.plan-list__row:focus-visible {
  outline: 2px solid var(--mbc-accent);
  outline-offset: -2px;
}

.plan-list__row--active {
  background: var(--mbc-accent-soft);
}

.plan-list__title {
  max-width: 100%;
  overflow-wrap: anywhere;
  font-size: var(--mbc-size-table);
  line-height: var(--mbc-leading-table);
  font-weight: 500;
}

.plan-list__meta {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
}

.plan-list__description {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}

.plan-list__tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--mbc-space-sm);
  margin-top: 2px;
}

@media (hover: hover) {
  .plan-list__row:not(.plan-list__row--active):hover {
    background: var(--mbc-surface-hover);
  }
}
</style>
