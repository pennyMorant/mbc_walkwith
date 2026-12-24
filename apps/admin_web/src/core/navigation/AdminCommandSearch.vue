<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import { useI18n } from "@/core/i18n/i18n";

import type { AdminNavigationItem } from "./admin_navigation";
import { type AdminSearchOption, useAdminSearch } from "./use_admin_search";

const props = withDefaults(
  defineProps<{
    fluid?: boolean;
    items: AdminNavigationItem[];
  }>(),
  { fluid: false }
);
const emit = defineEmits<{ navigate: [path: string] }>();
const { t } = useI18n();
const autocompleteRef = ref<{ $el?: HTMLElement } | null>(null);
const {
  clear,
  error,
  isFetching,
  options,
  searchText,
  selectedOption
} = useAdminSearch(computed(() => props.items), t);
const errorMessage = computed(() =>
  error.value ? formatApiErrorMessage(error.value, t, t("nav.searchFailed")) : ""
);

function select(option: AdminSearchOption | null) {
  if (!option) return;
  emit("navigate", option.path);
  clear();
}

function handleGlobalKeydown(event: KeyboardEvent) {
  if (props.fluid) return;
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    const input = autocompleteRef.value?.$el?.querySelector("input");
    input?.focus();
    input?.select();
  }
}

onMounted(() => window.addEventListener("keydown", handleGlobalKeydown));
onBeforeUnmount(() => window.removeEventListener("keydown", handleGlobalKeydown));
</script>

<template>
  <v-autocomplete
    ref="autocompleteRef"
    v-model="selectedOption"
    v-model:search="searchText"
    :items="options"
    :placeholder="t('nav.searchPlaceholder')"
    :no-data-text="t('nav.searchEmpty')"
    :loading="isFetching"
    :error-messages="errorMessage"
    prepend-inner-icon="mdi-magnify"
    variant="solo-filled"
    density="compact"
    hide-details="auto"
    clearable
    return-object
    :class="[
      'admin-command-search',
      { 'admin-command-search--fluid': fluid }
    ]"
    @update:model-value="select"
  >
    <template v-if="!fluid && !searchText" #append-inner>
      <kbd class="admin-command-search__kbd" aria-hidden="true">⌘K</kbd>
    </template>
  </v-autocomplete>
</template>

<style scoped>
.admin-command-search {
  width: min(38vw, 520px);
  max-width: 520px;
  margin-inline: 24px;
}

.admin-command-search--fluid {
  width: 100%;
  max-width: none;
  margin-inline: 0;
}

.admin-command-search__kbd {
  display: inline-flex;
  align-items: center;
  padding: 2px 6px;
  border: 1px solid var(--admin-border-subtle);
  border-radius: 6px;
  font-family: inherit;
  font-size: 11px;
  font-weight: 600;
  line-height: 1.2;
  color: rgb(var(--v-theme-on-surface-variant));
  background: color-mix(in srgb, rgb(var(--v-theme-surface)) 72%, transparent);
  pointer-events: none;
}
</style>
