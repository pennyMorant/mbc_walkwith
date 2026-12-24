<script setup lang="ts">
import { computed, ref, useId } from "vue";
import { useDisplay } from "vuetify";

import { useI18n } from "@/core/i18n/i18n";

import type { AdminFilterBarState } from "./use_admin_filters";

const props = defineProps<{
  /** The list's filter state from `useAdminFilters`. */
  state: AdminFilterBarState;
}>();

const slots = defineSlots<{
  default?: () => unknown;
  heading?: () => unknown;
  meta?: () => unknown;
  search?: () => unknown;
}>();

const { t } = useI18n();
const { xs } = useDisplay();
const expanded = ref(false);
const panelId = `admin-filter-bar-${useId()}`;
const activeCount = computed(() => props.state.activeCount.value);
const folds = computed(() => xs.value && Boolean(slots.default));
const panelVisible = computed(() => !folds.value || expanded.value);
const clearVisible = computed(() => props.state.hasActiveFilters.value);
</script>

<template>
  <div class="admin-filter-bar" :class="{ 'admin-filter-bar--folded': folds }">
    <div v-if="$slots.heading" class="admin-filter-bar__heading">
      <slot name="heading" />
    </div>
    <div v-if="$slots.search" class="admin-filter-bar__search">
      <slot name="search" />
    </div>
    <v-btn
      v-if="folds"
      class="admin-filter-bar__toggle"
      variant="tonal"
      prepend-icon="mdi-tune-variant"
      :append-icon="expanded ? 'mdi-chevron-up' : 'mdi-chevron-down'"
      :aria-expanded="expanded ? 'true' : 'false'"
      :aria-controls="panelId"
      @click="expanded = !expanded"
    >
      {{ t("filters.toggle") }}
      <span v-if="activeCount > 0" class="admin-filter-bar__count admin-tabular">
        {{ activeCount }}
      </span>
    </v-btn>
    <div
      v-if="$slots.default"
      v-show="panelVisible"
      :id="panelId"
      class="admin-filter-bar__controls"
    >
      <slot />
    </div>
    <div v-if="clearVisible || $slots.meta" class="admin-filter-bar__end">
      <v-btn
        v-if="clearVisible"
        class="admin-filter-bar__clear"
        variant="text"
        prepend-icon="mdi-filter-remove-outline"
        @click="state.clear()"
      >
        {{ t("filters.clear") }}
      </v-btn>
      <div v-if="$slots.meta" class="admin-filter-bar__meta">
        <slot name="meta" />
      </div>
    </div>
  </div>
</template>

<style scoped>
.admin-filter-bar {
  display: flex;
  min-width: 0;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 10px;
}

.admin-filter-bar__heading {
  min-width: 0;
  flex: 1 1 100%;
}

.admin-filter-bar__search {
  min-width: 200px;
  max-width: 320px;
  flex: 1 1 240px;
}

/* Desktop: the selects wrap as siblings of the search field. */
.admin-filter-bar__controls {
  display: contents;
}

/* Every control in the row is 34 high. Selects take the width their choice
 * needs, so "Status: All" is not a wide empty box; other controls share
 * the row and grow a little. */
.admin-filter-bar :deep(.v-input--density-compact) {
  --v-input-control-height: 34px;
}

.admin-filter-bar :deep(.v-input--density-compact .v-field__input) {
  min-height: 34px;
  padding-top: 0;
  padding-bottom: 0;
}

.admin-filter-bar :deep(.v-input--density-compact .v-field__prepend-inner),
.admin-filter-bar :deep(.v-input--density-compact .v-field__append-inner),
.admin-filter-bar :deep(.v-input--density-compact .v-field__clearable) {
  align-items: center;
  padding-top: 0;
}

.admin-filter-bar__controls > :deep(*),
.admin-filter-bar__controls :deep(.admin-filter-control) {
  min-width: 150px;
  max-width: 240px;
  flex: 1 1 160px;
}

.admin-filter-bar__controls > :deep(.admin-filter-select) {
  min-width: 0;
  max-width: 280px;
  flex: 0 0 auto;
}

/* A typed filter ("Speaker: Type…") is a little wider than its words, so
   there is room to type, and does not stretch across the row. */
.admin-filter-bar__controls > :deep(.admin-filter-text) {
  min-width: 0;
  max-width: 220px;
  flex: 0 1 180px;
}

.admin-filter-bar__end {
  display: flex;
  min-width: 0;
  flex: 0 0 auto;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-inline-start: auto;
}

.admin-filter-bar__meta {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 8px;
}

.admin-filter-bar__count {
  display: inline-flex;
  min-width: 20px;
  height: 20px;
  margin-inline-start: 6px;
  padding-inline: 6px;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  color: var(--mbc-on-accent);
  background: var(--mbc-accent);
  font-size: var(--mbc-size-caption);
  font-weight: 600;
}

/* Phone: the search stays, the other filters fold behind one button. */
.admin-filter-bar--folded .admin-filter-bar__search {
  max-width: none;
  flex: 1 1 100%;
}

.admin-filter-bar--folded .admin-filter-bar__controls {
  display: flex;
  width: 100%;
  flex-direction: column;
  gap: 8px;
}

.admin-filter-bar--folded .admin-filter-bar__controls > :deep(*),
.admin-filter-bar--folded .admin-filter-bar__controls :deep(.admin-filter-control) {
  width: 100%;
  max-width: none;
  flex: 0 0 auto;
}

/* Search, then the Filters button beside Clear filters, then the open panel. */
.admin-filter-bar--folded .admin-filter-bar__toggle,
.admin-filter-bar--folded .admin-filter-bar__end {
  order: 1;
}

.admin-filter-bar--folded .admin-filter-bar__end {
  margin-inline-start: 0;
}

.admin-filter-bar--folded .admin-filter-bar__controls {
  order: 2;
}
</style>
