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
  <v-card class="pa-5">
    <AdminPanelHeader :title="t('givingPage.categories.title')" />
    <div v-if="rows.length > 0" class="giving-category-bars mt-4">
      <div
        v-for="row in rows"
        :key="row.category"
        class="giving-category-bars__row"
      >
        <div class="d-flex align-baseline justify-space-between ga-2">
          <span class="text-body-2 font-weight-medium text-truncate">
            {{ label("category", row.category) }}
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
          <span>{{ givingGiftCount(t, row.count) }}</span>
          <span>{{ row.sharePct }}%</span>
        </div>
      </div>
    </div>
    <div v-else class="text-body-2 text-medium-emphasis mt-3">
      {{ t("givingPage.categories.empty") }}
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
