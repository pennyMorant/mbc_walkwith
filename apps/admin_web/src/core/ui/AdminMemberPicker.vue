<script setup lang="ts">
import { computed, ref, watch } from "vue";

import { useI18n } from "@/core/i18n/i18n";
import {
  usePersonName,
  usePersonNameOptions,
  type AdminNameOption,
  type PersonPickerSource
} from "@/core/query/use_admin_name_options";

/**
 * Picks a member (or, with `source="newcomers"`, a newcomer) by name or
 * email and holds the person's id, as the group picker holds a group's id.
 * It searches once typing pauses and is offered only to accounts that can
 * read those people: the page passes `enabled` from `users:read` (members)
 * or `newcomers:read`. Without it the picker is not shown, or with
 * `explainWhenHidden` says why; it never asks for a typed id.
 */
const model = defineModel<string>({ required: true });
const props = withDefaults(
  defineProps<{
    label: string;
    enabled: boolean;
    source?: PersonPickerSource;
    /** For a filter: the title of "" (everyone), listed first. */
    allTitle?: string;
    /** People to offer before the ones found (the audit page's admin accounts). */
    extraItems?: AdminNameOption[];
    explainWhenHidden?: boolean;
    density?: "compact" | "comfortable" | "default";
    disabled?: boolean;
    hideDetails?: boolean;
  }>(),
  {
    source: "members",
    extraItems: () => [],
    explainWhenHidden: false,
    density: "compact",
    disabled: false,
    hideDetails: false
  }
);

const { t } = useI18n();
const fieldDensity = computed(() => props.density ?? "compact");
const search = ref("");
// Names of the people this picker has listed, so a chosen person keeps
// their name after the next search.
const knownTitles = ref(new Map<string, string>());

const knownTitle = computed(() =>
  model.value
    ? (knownTitles.value.get(model.value) ??
      props.extraItems.find((item) => item.value === model.value)?.title)
    : undefined
);
// A value the page set (a saved link) is named by one lookup.
const saved = usePersonName(
  props.source,
  () => props.enabled && !knownTitle.value,
  () => model.value
);
const currentTitle = computed(() => {
  if (!model.value) return props.allTitle ?? "";
  return (
    knownTitle.value ??
    saved.option.value?.title ??
    t(props.source === "newcomers" ? "filters.currentNewcomer" : "filters.currentMember")
  );
});
// After a choice the field shows the chosen title; that is not a search.
const serverSearch = computed(() =>
  model.value && search.value === currentTitle.value ? "" : search.value
);
const { options, query } = usePersonNameOptions(
  props.source,
  () => props.enabled,
  serverSearch
);

watch(options, (found) => {
  for (const option of found) knownTitles.value.set(option.value, option.title);
});

const items = computed<AdminNameOption[]>(() => {
  const text = serverSearch.value.trim().toLowerCase();
  const list: AdminNameOption[] = [];
  if (props.allTitle !== undefined) list.push({ title: props.allTitle, value: "" });
  list.push(
    ...props.extraItems.filter(
      (item) => !text || item.title.toLowerCase().includes(text)
    )
  );
  for (const option of options.value) {
    if (!list.some((item) => item.value === option.value)) list.push(option);
  }
  if (model.value && !list.some((item) => item.value === model.value)) {
    list.push({ title: currentTitle.value, value: model.value });
  }
  return list;
});

function choose(value: string | null) {
  model.value = value ?? "";
}
</script>

<template>
  <v-autocomplete
    v-if="enabled"
    v-model:search="search"
    :model-value="model"
    :label="label"
    :items="items"
    :loading="query.isFetching.value"
    :placeholder="t('filters.personSearch')"
    :no-data-text="t('filters.noMatches')"
    :density="fieldDensity"
    :disabled="disabled === true"
    :hide-details="hideDetails === true"
    variant="outlined"
    prepend-inner-icon="mdi-account-search-outline"
    no-filter
    clearable
    @update:model-value="choose"
  />
  <p v-else-if="explainWhenHidden" class="admin-member-picker__note text-body-2">
    {{ t(source === "newcomers" ? "filters.newcomerNeedsAccess" : "filters.memberNeedsAccess") }}
  </p>
</template>

<style scoped>
.admin-member-picker__note {
  margin: 0 0 16px;
  color: rgb(var(--v-theme-on-surface-variant));
}
</style>
