<script setup lang="ts">
import { computed } from "vue";

import { useI18n } from "@/core/i18n/i18n";

// A typed filter in the filter bar, sized like the selects beside it. Its
// quiet "Speaker: Type…" says it takes text, where a select shows a choice
// and a chevron; once typed it reads "Speaker: Lee" on the accent's soft
// colour.
defineOptions({ inheritAttrs: false });
const props = defineProps<{ label: string }>();
const model = defineModel<string | null | undefined>();
const { t } = useI18n();

const prefix = computed(() => t("filters.prefix").replace("{label}", props.label));
const isSet = computed(() => (model.value ?? "").trim() !== "");
</script>

<template>
  <v-text-field
    v-model="model"
    v-bind="$attrs"
    :aria-label="label"
    :placeholder="t('filters.type')"
    density="compact"
    variant="outlined"
    hide-details
    class="admin-filter-text admin-filter-control"
    :class="{ 'admin-filter-text--set': isSet }"
  >
    <template #prepend-inner>
      <span class="admin-filter-text__label" aria-hidden="true">{{ prefix }}</span>
    </template>
  </v-text-field>
</template>

<style scoped>
.admin-filter-text {
  --v-input-control-height: 34px;
}

.admin-filter-text :deep(.v-field) {
  padding-inline-start: 12px;
  font-size: var(--mbc-size-table);
}

.admin-filter-text :deep(.v-field__prepend-inner) {
  align-items: center;
  padding-top: 0;
}

.admin-filter-text__label {
  color: var(--mbc-text-2);
  white-space: nowrap;
}

.admin-filter-text :deep(.v-field__input) {
  min-height: 34px;
  padding-top: 0;
  padding-bottom: 0;
  padding-inline-start: 2px;
}

.admin-filter-text :deep(.v-field__input::placeholder),
.admin-filter-text :deep(input::placeholder) {
  color: var(--mbc-text-3);
  opacity: 1;
}

.admin-filter-text--set :deep(.v-field) {
  background: var(--mbc-accent-soft);
  color: var(--mbc-accent);
}

.admin-filter-text--set :deep(.v-field:not(.v-field--focused) .v-field__outline) {
  color: color-mix(in srgb, var(--mbc-accent) 40%, transparent) !important;
}

.admin-filter-text--set .admin-filter-text__label {
  color: var(--mbc-accent);
}
</style>
