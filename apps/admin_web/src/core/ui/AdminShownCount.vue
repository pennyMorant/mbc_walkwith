<script setup lang="ts">
import { computed } from "vue";

import { useI18n } from "@/core/i18n/i18n";

/**
 * How many rows the list shows. Admin lists load a page at a time and the
 * API returns no totals, so this says "shown", and says more rows can load
 * below when the list has another page.
 */
const props = defineProps<{ count: number; more?: boolean }>();

const { t } = useI18n();
const text = computed(() =>
  t(props.more ? "filters.shownMore" : "filters.shown").replace(
    "{count}",
    String(props.count)
  )
);
</script>

<template>
  <span v-if="count > 0" class="admin-shown-count admin-tabular">{{ text }}</span>
</template>

<style scoped>
.admin-shown-count {
  color: var(--mbc-text-2);
  font-size: var(--mbc-size-caption);
  white-space: nowrap;
}
</style>
