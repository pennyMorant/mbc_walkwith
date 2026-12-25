<script setup lang="ts">
import type { ContentLocale, LocalizedResourceType } from "@mbc/api-contracts";
import { computed, reactive, ref, watch } from "vue";
import { VCard } from "vuetify/components";

import { useI18n } from "@/core/i18n/i18n";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";

import { useContentTranslations } from "../composables/use_content_translations";
import { contentTranslationTone } from "../content_localization_presenters";

const props = withDefaults(
  defineProps<{
    resourceType: LocalizedResourceType;
    resourceId: string;
    revision: number;
    fields: Record<string, string>;
    canEdit: boolean;
    canUseAi: boolean;
    sourceLocale?: ContentLocale;
    /** Inside another card: an inset group instead of a card of its own. */
    inset?: boolean;
  }>(),
  { sourceLocale: "zh-Hans", inset: false }
);
const emit = defineEmits<{
  "update:sourceLocale": [locale: ContentLocale];
}>();

const localeOptions: Array<{ title: string; value: ContentLocale }> = [
  { title: "English", value: "en" },
  { title: "Español", value: "es" },
  { title: "简体中文", value: "zh-Hans" },
  { title: "繁體中文", value: "zh-Hant" }
];

const { t } = useI18n();
const locale = ref<ContentLocale>("en");
const fields = reactive<Record<string, string>>({});
const {
  actionError,
  generate: generateTranslation,
  generateMissing,
  isGenerating,
  isGeneratingAll,
  isSaving,
  save: saveTranslation,
  translationState,
  translationsByLocale
} = useContentTranslations({
  resource: () => ({
    type: props.resourceType,
    id: props.resourceId,
    revision: props.revision
  }),
  t,
  confirmOverwrite: () => window.confirm(t("localization.confirmOverwrite")),
  onGenerated: (generatedLocale, translation) => {
    if (generatedLocale === locale.value) {
      Object.assign(fields, translation.fields);
    }
  }
});
const current = computed(() => translationsByLocale.value.get(locale.value));
const selectedSourceLocale = computed({
  get: () => props.sourceLocale,
  set: (value: ContentLocale) => emit("update:sourceLocale", value)
});
const isSourceLocale = computed(
  () => locale.value === selectedSourceLocale.value
);
const currentStatus = computed(() => {
  if (isSourceLocale.value) return t("localization.source");
  if (!current.value) return t("localization.missing");
  return current.value.source === "ai"
    ? t("localization.aiGenerated")
    : t("localization.handwritten");
});
watch(
  [current, () => props.fields, selectedSourceLocale],
  () => {
    const next = isSourceLocale.value ? props.fields : current.value?.fields ?? props.fields;
    for (const key of Object.keys(fields)) delete fields[key];
    Object.assign(fields, next);
  },
  { immediate: true, deep: true }
);

function save() {
  if (!props.canEdit || isSourceLocale.value) return;
  saveTranslation(locale.value, { ...fields });
}

function generate() {
  if (!props.canEdit || !props.canUseAi || isSourceLocale.value) return;
  generateTranslation(locale.value);
}

function generateAll() {
  if (!props.canEdit || !props.canUseAi) return;
  return generateMissing(
    localeOptions
      .map((item) => item.value)
      .filter((value) => value !== selectedSourceLocale.value)
  );
}

function translationChipLabel(targetLocale: ContentLocale) {
  const state = translationState(targetLocale);
  if (state === "generating") return t("localization.generating");
  if (state === "failed") return t("localization.failed");
  return state === "ready" ? t("localization.ready") : t("localization.missing");
}
</script>

<template>
  <component
    :is="inset ? 'div' : VCard"
    class="content-localization mt-5"
    :class="{ 'content-localization--inset': inset }"
  >
    <div class="pa-5 pb-3">
      <AdminPanelHeader :title="t('localization.title')">
        <template #actions>
          <v-btn
            size="small"
            variant="outlined"
            :disabled="!canEdit || !canUseAi || isGeneratingAll"
            :loading="isGeneratingAll"
            @click="generateAll"
          >
            {{ t("localization.generateMissing") }}
          </v-btn>
        </template>
      </AdminPanelHeader>
    </div>
    <v-tabs v-model="locale" density="compact" grow>
      <v-tab
        v-for="item in localeOptions"
        :key="item.value"
        :value="item.value"
      >
        {{ item.title }}
        <AdminStatusBadge
          v-if="item.value !== selectedSourceLocale"
          class="ml-2"
          :label="translationChipLabel(item.value)"
          :tone="contentTranslationTone(translationState(item.value))"
        />
      </v-tab>
    </v-tabs>
    <v-card-text>
      <v-select
        v-model="selectedSourceLocale"
        :items="localeOptions"
        :label="t('localization.sourceLanguage')"
        density="compact"
        class="mb-2"
      />
      <div class="d-flex align-center justify-space-between ga-3 mb-4">
        <AdminStatusBadge :label="currentStatus" />
        <span v-if="isGeneratingAll" class="text-caption text-medium-emphasis">
          {{ t("localization.generating") }}
        </span>
      </div>
      <v-alert v-if="actionError" class="mb-4" type="error" variant="tonal">
        {{ actionError }}
      </v-alert>
      <v-textarea
        v-for="(_, key) in props.fields"
        :key="key"
        v-model="fields[key]"
        :label="key"
        rows="2"
        auto-grow
        density="compact"
        :readonly="isSourceLocale"
      />
    </v-card-text>
    <v-card-actions>
      <v-btn
        color="primary"
        :disabled="!canEdit || isSourceLocale"
        :loading="isSaving"
        @click="save"
      >
        {{ t("common.save") }}
      </v-btn>
      <v-btn
        variant="outlined"
        :disabled="!canEdit || !canUseAi || isSourceLocale || isGeneratingAll"
        :loading="isGenerating && !isGeneratingAll"
        @click="generate"
      >
        {{ t("localization.autoTranslate") }}
      </v-btn>
    </v-card-actions>
  </component>
</template>

<style scoped>
.content-localization--inset {
  border-radius: var(--mbc-radius-md);
  background: var(--mbc-surface-subtle);
}
</style>
