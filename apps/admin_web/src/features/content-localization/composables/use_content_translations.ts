import type {
  ContentLocale,
  LocalizedContent,
  LocalizedResourceType
} from "@mbc/api-contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/vue-query";
import { computed, ref } from "vue";

import { formatApiErrorMessage } from "@/core/api/api_errors";
import {
  autoTranslateContentLocalization,
  listContentLocalizations,
  saveContentLocalization
} from "@/core/api/content_localizations";
import type { useI18n } from "@/core/i18n/i18n";

import type { ContentTranslationState } from "../content_localization_presenters";

type ContentTranslationsOptions = {
  resource: () => { type: LocalizedResourceType; id: string; revision: number };
  t: ReturnType<typeof useI18n>["t"];
  confirmOverwrite: () => boolean;
  onGenerated: (locale: ContentLocale, translation: LocalizedContent) => void;
};

/** The translations stored for a resource's revision, and the writes to them. */
export function useContentTranslations({
  resource,
  t,
  confirmOverwrite,
  onGenerated
}: ContentTranslationsOptions) {
  const queryClient = useQueryClient();
  const generatingLocales = ref<ContentLocale[]>([]);
  const failedLocales = ref<ContentLocale[]>([]);
  const actionError = ref("");
  const queryKey = computed(() => [
    "content-localizations",
    resource().type,
    resource().id
  ]);
  const translations = useQuery({
    queryKey,
    queryFn: () => listContentLocalizations(resource().type, resource().id),
    enabled: computed(() => Boolean(resource().id))
  });
  const translationsByLocale = computed(
    () =>
      new Map(
        (translations.data.value?.items ?? [])
          .filter((item) => item.sourceVersion === resource().revision)
          .map((item) => [item.locale, item])
      )
  );
  const isGeneratingAll = computed(() => generatingLocales.value.length > 0);
  const reload = () =>
    queryClient.invalidateQueries({ queryKey: queryKey.value });

  const saveMutation = useMutation({
    mutationFn: (input: {
      locale: ContentLocale;
      fields: Record<string, string>;
    }) =>
      saveContentLocalization(resource().type, resource().id, input.locale, {
        sourceVersion: resource().revision,
        source: "admin",
        provider: null,
        model: null,
        fields: input.fields
      }),
    onSuccess: reload
  });

  const autoMutation = useMutation({
    mutationFn: (locale: ContentLocale) =>
      autoTranslateContentLocalization(
        resource().type,
        resource().id,
        locale,
        resource().revision
      ),
    onSuccess: (value, locale) => onGenerated(locale, value),
    // A failure can mean that someone saved a translation meanwhile. The list
    // is read again before the next try, which then asks before overwriting.
    onSettled: reload
  });

  function save(locale: ContentLocale, fields: Record<string, string>) {
    actionError.value = "";
    saveMutation.mutate(
      { locale, fields },
      {
        onError: (error) => {
          actionError.value = formatApiErrorMessage(error, t);
        }
      }
    );
  }

  function generationError(error: unknown) {
    return formatApiErrorMessage(error, t, t("localization.generationFailed"));
  }

  function generate(locale: ContentLocale) {
    if (autoMutation.isPending.value) return;
    actionError.value = "";
    if (translationsByLocale.value.has(locale) && !confirmOverwrite()) return;
    autoMutation.mutate(locale, {
      onError: (error) => {
        actionError.value = generationError(error);
      }
    });
  }

  /** Translates, one after another, the locales that have no translation. */
  async function generateMissing(locales: ContentLocale[]) {
    if (isGeneratingAll.value) return;
    const targets = locales.filter(
      (locale) => !translationsByLocale.value.has(locale)
    );
    if (targets.length === 0) return;
    actionError.value = "";
    failedLocales.value = [];
    const reasons = new Set<string>();

    generatingLocales.value = targets;
    try {
      for (const target of targets) {
        try {
          await autoMutation.mutateAsync(target);
        } catch (error) {
          failedLocales.value = [...failedLocales.value, target];
          reasons.add(generationError(error));
        }
      }
    } finally {
      generatingLocales.value = [];
      if (reasons.size > 0) {
        actionError.value = [
          t("localization.someGenerationFailed"),
          ...reasons
        ].join(" ");
      }
    }
  }

  function translationState(locale: ContentLocale): ContentTranslationState {
    if (generatingLocales.value.includes(locale)) return "generating";
    if (translationsByLocale.value.has(locale)) return "ready";
    return failedLocales.value.includes(locale) ? "failed" : "missing";
  }

  return {
    actionError,
    generate,
    generateMissing,
    isGenerating: autoMutation.isPending,
    isGeneratingAll,
    isSaving: saveMutation.isPending,
    save,
    translationState,
    translationsByLocale
  };
}
