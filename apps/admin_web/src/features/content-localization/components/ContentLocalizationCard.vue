<script setup lang="ts">
import type { ContentLocale, LocalizedResourceType } from "@mbc/api-contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, reactive, ref, watch } from "vue";
import { VCard } from "vuetify/components";

import {
  autoTranslateContentLocalization,
  listContentLocalizations,
  saveContentLocalization
} from "@/core/api/content_localizations";
import { useI18n } from "@/core/i18n/i18n";
import AdminPanelHeader from "@/core/ui/AdminPanelHeader.vue";
import AdminStatusBadge from "@/core/ui/AdminStatusBadge.vue";

import {
  contentTranslationTone,
  type ContentTranslationState
} from "../content_localization_presenters";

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
const queryClient = useQueryClient();
const locale = ref<ContentLocale>("en");
const fields = reactive<Record<string, string>>({});
const generatingLocales = ref<ContentLocale[]>([]);
const failedLocales = ref<ContentLocale[]>([]);
const actionError = ref("");
const queryKey = computed(() => [
  "content-localizations",
  props.resourceType,
  props.resourceId
]);
const translations = useQuery({
  queryKey,
  queryFn: () =>
    listContentLocalizations(props.resourceType, props.resourceId),
  enabled: computed(() => Boolean(props.resourceId))
});
const current = computed(() =>
  translations.data.value?.items.find(
    (item) =>
      item.locale === locale.value && item.sourceVersion === props.revision
  )
);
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
const isGeneratingAll = computed(() => generatingLocales.value.length > 0);
const translationsByLocale = computed(
  () =>
    new Map(
      (translations.data.value?.items ?? [])
        .filter((translation) => translation.sourceVersion === props.revision)
        .map((translation) => [translation.locale, translation])
    )
);

watch(
  [current, () => props.fields, selectedSourceLocale],
  () => {
    const next = isSourceLocale.value ? props.fields : current.value?.fields ?? props.fields;
    for (const key of Object.keys(fields)) delete fields[key];
    Object.assign(fields, next);
  },
  { immediate: true, deep: true }
);

const saveMutation = useMutation({
  mutationFn: () =>
    saveContentLocalization(props.resourceType, props.resourceId, locale.value, {
      sourceVersion: props.revision,
      source: "admin",
      provider: null,
      model: null,
      fields: { ...fields }
    }),
  onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKey.value })
});

const autoMutation = useMutation({
  mutationFn: (targetLocale: ContentLocale) =>
    autoTranslateContentLocalization(
      props.resourceType,
      props.resourceId,
      targetLocale,
      props.revision
    ),
  onSuccess: async (value, targetLocale) => {
    if (targetLocale === locale.value) Object.assign(fields, value.fields);
    await queryClient.invalidateQueries({ queryKey: queryKey.value });
  }
});

function save() {
  if (!props.canEdit || isSourceLocale.value) return;
  actionError.value = "";
  saveMutation.mutate();
}

function generate(localeToGenerate = locale.value) {
  if (
    !props.canEdit ||
    !props.canUseAi ||
    localeToGenerate === selectedSourceLocale.value ||
    autoMutation.isPending.value
  ) {
    return;
  }
  actionError.value = "";
  const existing = translationsByLocale.value.get(localeToGenerate);
  if (
    existing &&
    !window.confirm(t("localization.confirmOverwrite"))
  ) {
    return;
  }
  autoMutation.mutate(localeToGenerate, {
    onError: () => {
      actionError.value = t("localization.generationFailed");
    }
  });
}

async function generateAll() {
  if (!props.canEdit || !props.canUseAi || isGeneratingAll.value) return;
  const targets = localeOptions
    .map((item) => item.value)
    .filter(
      (value) =>
        value !== selectedSourceLocale.value &&
        !translationsByLocale.value.has(value)
    );
  if (targets.length === 0) return;
  actionError.value = "";
  failedLocales.value = [];

  generatingLocales.value = targets;
  try {
    for (const target of targets) {
      try {
        await autoMutation.mutateAsync(target);
      } catch {
        failedLocales.value = [...failedLocales.value, target];
      }
    }
  } finally {
    generatingLocales.value = [];
    if (failedLocales.value.length > 0) {
      actionError.value = t("localization.someGenerationFailed");
    }
  }
}

function translationState(targetLocale: ContentLocale): ContentTranslationState {
  if (generatingLocales.value.includes(targetLocale)) return "generating";
  if (failedLocales.value.includes(targetLocale)) return "failed";
  return translationsByLocale.value.has(targetLocale) ? "ready" : "missing";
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
        :loading="saveMutation.isPending.value"
        @click="save"
      >
        {{ t("common.save") }}
      </v-btn>
      <v-btn
        variant="outlined"
        :disabled="!canEdit || !canUseAi || isSourceLocale || isGeneratingAll"
        :loading="autoMutation.isPending.value && !isGeneratingAll"
        @click="generate()"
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
