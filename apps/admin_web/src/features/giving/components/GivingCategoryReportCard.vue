<script setup lang="ts">
import type { GivingSummary } from "@mbc/api-contracts";
import { computed } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";

import { givingGiftCount } from "../giving_presenters";

const props = defineProps<{
  summary: GivingSummary | undefined;
  dollars: (amountCents: number | undefined) => string;
  label: (group: "category", value: string) => string;
}>();

const { t } = useI18n();

const rows = computed(() => {
  const categories = props.summary?.byCategory ?? [];
  const total = categories.reduce((sum, item) => sum + Math.max(0, item.amountCents), 0);
  return categories.map((item) => ({
    ...item,
    sharePct: total > 0 ? Math.round((Math.max(0, item.amountCents) / total) * 100) : 0
  }));
});
</script>

<template>
  <v-card class="giving-categories">
    <AdminPanelHeader :title="t('givingPage.categories.title')" />
    <div v-if="rows.length > 0" class="giving-categories__rows">
      <div v-for="row in rows" :key="row.category" class="giving-categories__row">
        <div class="giving-categories__line">
          <span class="giving-categories__name text-truncate">
            {{ label("category", row.category) }}
          </span>
          <span class="giving-categories__amount admin-tabular">
            {{ dollars(row.amountCents) }}
          </span>
        </div>
        <div class="admin-viz-track" role="presentation">
          <div
            class="admin-viz-fill"
            :style="{ width: `${Math.max(row.sharePct, row.amountCents > 0 ? 3 : 0)}%` }"
          />
        </div>
        <div class="giving-categories__line giving-categories__meta admin-tabular">
          <span>{{ givingGiftCount(t, row.count) }}</span>
          <span>{{ row.sharePct }}%</span>
        </div>
      </div>
    </div>
    <p v-else class="giving-categories__empty">
      {{ t("givingPage.categories.empty") }}
    </p>
  </v-card>
</template>

<style scoped>
.giving-categories {
  padding: var(--mbc-space-lg);
}

.giving-categories__rows {
  display: grid;
  gap: var(--mbc-space-lg);
  margin-top: var(--mbc-space-lg);
}

.giving-categories__row {
  display: grid;
  min-width: 0;
  gap: var(--mbc-space-xs);
}

.giving-categories__line {
  display: flex;
  min-width: 0;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--mbc-space-sm);
}

.giving-categories__name,
.giving-categories__amount {
  font-size: var(--mbc-size-table);
  line-height: var(--mbc-leading-table);
  font-weight: 500;
}

.giving-categories__amount {
  white-space: nowrap;
}

.giving-categories__meta,
.giving-categories__empty {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  line-height: var(--mbc-leading-caption);
}

.giving-categories__empty {
  margin: var(--mbc-space-lg) 0 0;
}
</style>
