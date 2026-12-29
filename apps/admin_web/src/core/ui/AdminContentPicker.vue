<script setup lang="ts">
import { computed } from "vue";

import { useAdminAuthStore } from "@/core/auth/auth_store";
import { useI18n } from "@/core/i18n/i18n";
import {
  useContentNameOptions,
  type ContentKind
} from "@/core/query/use_content_name_options";

import AdminMemberPicker from "./AdminMemberPicker.vue";

/** Picks a course, reading plan, sermon and so on by name, and holds its id. */
const model = defineModel<string>({ required: true });
const props = defineProps<{
  kind: ContentKind | "sermon";
  label: string;
  disabled: boolean;
  errorMessages: string[];
}>();
/** The chosen content's name, for a title beside it. */
const emit = defineEmits<{ chosen: [name: string] }>();

const authStore = useAdminAuthStore();
const { t } = useI18n();
const { canPick, failed, loading, options } = useContentNameOptions(
  () => (props.kind === "sermon" ? null : props.kind),
  authStore.can
);
const noData = computed(() => t(failed.value ? "common.error" : "filters.noMatches"));

function choose(id: string | null) {
  model.value = id ?? "";
  const name = options.value.find(({ value }) => value === id)?.title;
  if (name) emit("chosen", name);
}
</script>

<template>
  <AdminMemberPicker
    v-if="kind === 'sermon'"
    v-model="model"
    source="sermons"
    :enabled="authStore.can('sermons:read')"
    explain-when-hidden
    :label="label"
    :disabled="disabled"
    :error-messages="errorMessages"
    @chosen="emit('chosen', $event)"
  />
  <v-autocomplete
    v-else-if="canPick"
    :model-value="model || null"
    :items="options"
    :loading="loading"
    :label="label"
    :no-data-text="noData"
    :disabled="disabled"
    :error-messages="errorMessages"
    density="compact"
    variant="outlined"
    hide-details="auto"
    @update:model-value="choose"
  />
  <p
    v-else
    class="text-body-2 mb-0"
    :class="errorMessages.length ? 'text-error' : 'text-medium-emphasis'"
  >
    {{ t("filters.contentNeedsAccess") }}
  </p>
</template>
