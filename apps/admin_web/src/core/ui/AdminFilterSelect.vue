<script setup lang="ts">
import { computed, nextTick, useTemplateRef } from "vue";
import { VAutocomplete, VSelect } from "vuetify/components";

import { useI18n } from "@/core/i18n/i18n";

defineOptions({ inheritAttrs: false });

const props = withDefaults(
  defineProps<{
    label: string;
    /** A picker of names (group, fund, sermon, person) that can be typed into. */
    picker?: boolean;
    /** Whether the filter is narrowing the list; read from the value when left out. */
    set?: boolean | undefined;
  }>(),
  { picker: false, set: undefined }
);
const model = defineModel<unknown>();
const { t } = useI18n();

const isSet = computed(() => props.set ?? valueIsSet(model.value));
const prefix = computed(() => t("filters.prefix").replace("{label}", props.label));

const field = useTemplateRef<{ $el: HTMLElement }>("field");

// A focused picker holds its current choice as text. Selected, the first key
// replaces it; otherwise "All groups" + "Young" would search for both.
async function selectChoiceText(focused: boolean) {
  if (!focused || !props.picker) return;
  await nextTick();
  field.value?.$el.querySelector("input")?.select();
}

function valueIsSet(value: unknown) {
  if (value === null || value === undefined || value === "") return false;
  return Array.isArray(value) ? value.length > 0 : true;
}
</script>

<template>
  <component
    :is="picker ? VAutocomplete : VSelect"
    ref="field"
    v-model="model"
    v-bind="$attrs"
    :prefix="prefix"
    :aria-label="label"
    density="compact"
    variant="outlined"
    hide-details
    class="admin-filter-select admin-filter-control"
    :class="{ 'admin-filter-select--set': isSet }"
    @update:focused="selectChoiceText"
  />
</template>

<style scoped>
/* Reads "Status: All ▾": the name and the choice on one compact control; a
   filter that narrows the list shows on the accent's soft colour. */
.admin-filter-select {
  --v-input-control-height: 34px;
}

.admin-filter-select :deep(.v-field) {
  font-size: var(--mbc-size-table);
}

.admin-filter-select.admin-filter-control :deep(.v-field .v-text-field__prefix) {
  min-height: 34px;
  padding: 0 0 0 12px;
  color: var(--mbc-text-2);
  opacity: 1;
}

.admin-filter-select.admin-filter-control :deep(.v-field .v-field__input) {
  min-height: 34px;
  padding-top: 0;
  padding-bottom: 0;
  padding-inline-start: 2px;
  flex-wrap: nowrap;
}

/* The control is as wide as its name and choice: Vuetify's grids let the
   field column shrink to nothing, so here it keeps its content width, and
   the hidden input takes no room. */
.admin-filter-select.admin-filter-control.v-input--horizontal {
  grid-template-columns: max-content minmax(max-content, 1fr) max-content;
}

.admin-filter-select.admin-filter-control :deep(.v-field) {
  grid-template-columns: min-content minmax(max-content, 1fr) min-content min-content;
}

/* The control is as wide as its choice: the hidden input takes no room. In a
   focused picker the input is what the admin types into, so it shows there. */
.admin-filter-select.admin-filter-control.v-select :deep(.v-field__input > input),
.admin-filter-select.admin-filter-control :deep(.v-field:not(.v-field--focused) .v-field__input > input) {
  width: 0;
  min-width: 0;
}

/* Room to type, also after a short choice such as "All". */
.admin-filter-select.admin-filter-control.v-autocomplete :deep(.v-field--focused .v-field__input) {
  min-width: 120px;
}

/* The choice is measured to the pixel; rounding must not turn a short name
   such as "All groups" into "All gr…". A very long one is cut at the
   control's edge. */
.admin-filter-select.admin-filter-control :deep(.v-select__selection),
.admin-filter-select.admin-filter-control :deep(.v-autocomplete__selection) {
  margin: 0;
  white-space: nowrap;
}

.admin-filter-select.admin-filter-control :deep(.v-select__selection-text),
.admin-filter-select.admin-filter-control :deep(.v-autocomplete__selection-text) {
  overflow: visible;
  text-overflow: clip;
}

.admin-filter-select.admin-filter-control :deep(.v-field__input) {
  overflow: hidden;
}

.admin-filter-select--set :deep(.v-field) {
  background: var(--mbc-accent-soft);
  color: var(--mbc-accent);
}

.admin-filter-select--set :deep(.v-field:not(.v-field--focused) .v-field__outline) {
  color: color-mix(in srgb, var(--mbc-accent) 40%, transparent) !important;
}

.admin-filter-select--set :deep(.v-text-field__prefix) {
  color: var(--mbc-accent);
}
</style>
