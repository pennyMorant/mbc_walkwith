<script setup lang="ts">
import type { GivingSummary } from "@mbc/api-contracts";
import { computed } from "vue";

import { useI18n } from "@/core/i18n/i18n";

const props = defineProps<{
  summary: GivingSummary | undefined;
  dollars: (amountCents: number | undefined) => string;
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
  <v-card class="pa-5 mt-4">
    <div class="d-flex align-center justify-space-between ga-2">
      <div class="text-subtitle-1 font-weight-bold">
        {{ t("Category report") }}
      </div>
      <span v-if="rows.length > 0" class="text-caption text-medium-emphasis admin-tabular">
        {{ rows.length }}
      </span>
    </div>
    <div v-if="rows.length > 0" class="giving-category-bars mt-4">
      <div
        v-for="row in rows"
        :key="row.category"
        class="giving-category-bars__row"
      >
        <div class="d-flex align-baseline justify-space-between ga-2">
          <span class="text-body-2 font-weight-medium text-truncate">
            {{ t(row.category) }}
          </span>
          <span class="text-body-2 font-weight-bold admin-tabular text-no-wrap">
            {{ dollars(row.amountCents) }}
          </span>
        </div>
        <div class="admin-viz-track mt-1" role="presentation">
          <div
            class="admin-viz-fill"
            :style="{ width: `${Math.max(row.sharePct, row.amountCents > 0 ? 3 : 0)}%` }"
          />
        </div>
        <div class="d-flex justify-space-between text-caption text-medium-emphasis admin-tabular mt-1">
          <span>{{ row.count }} {{ t("Transactions") }}</span>
          <span>{{ row.sharePct }}%</span>
        </div>
      </div>
    </div>
    <div v-else class="text-body-2 text-medium-emphasis mt-3">
      {{ t("No giving transactions match the current filters.") }}
    </div>
  </v-card>
</template>

<style scoped>
.giving-category-bars {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.giving-category-bars__row {
  min-width: 0;
}
</style>
