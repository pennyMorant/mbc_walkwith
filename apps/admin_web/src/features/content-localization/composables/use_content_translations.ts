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
import { useCommandFailure } from "@/core/ui/use_command_failure";

import type { ContentTranslationState } from "../content_localization_presenters";

type TranslatedResource = {
  type: LocalizedResourceType;
  id: string;
  revision: number;
};

type ContentTranslationsOptions = {
  resource: () => TranslatedResource;
  t: ReturnType<typeof useI18n>["t"];
  confirmOverwrite: () => boolean;
  /** Whether the admin typed a translation in this language and has not saved it. */
  hasDraft: (locale: ContentLocale) => boolean;
  /** A translation the admin saved, or asked for in place of what was there. */
  onStored: (translation: LocalizedContent) => void;
};

/**
 * The translations stored for a resource's revision, and the writes to them.
 * A write keeps the resource and revision it was started for: the page may
 * show another record before it answers.
 */
export function useContentTranslations({
  resource,
  t,
  confirmOverwrite,
  hasDraft,
  onStored
}: ContentTranslationsOptions) {
  const queryClient = useQueryClient();
  const generatingLocales = ref<ContentLocale[]>([]);
  const failedLocales = ref<ContentLocale[]>([]);
  const actionError = ref("");
  const reportFailure = useCommandFailure(t);
  const translations = useQuery({
    queryKey: computed(() => listKey(resource())),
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

  /** Shows a stored translation at once; the list is then read again. */
  function store(target: TranslatedResource, translation: LocalizedContent) {
    queryClient.setQueryData<Awaited<ReturnType<typeof listContentLocalizations>>>(
      listKey(target),
      (list) =>
        list && {
          ...list,
          items: [
            ...list.items.filter((item) => item.locale !== translation.locale),
            translation
          ]
        }
    );
  }

  const reload = (target: TranslatedResource) =>
    queryClient.invalidateQueries({ queryKey: listKey(target) });

  const isShown = (target: TranslatedResource) =>
    resource().type === target.type && resource().id === target.id;

  function showError(target: TranslatedResource, error: unknown) {
    reportFailure(
      error,
      isShown(target),
      (message) => (actionError.value = message)
    );
  }

  const saveMutation = useMutation({
    mutationFn: ({ target, locale, fields }: {
      target: TranslatedResource;
      locale: ContentLocale;
      fields: Record<string, string>;
    }) =>
      saveContentLocalization(target.type, target.id, locale, {
        sourceVersion: target.revision,
        source: "admin",
        provider: null,
        model: null,
        fields
      }),
    onSuccess: (translation, { target }) => {
      store(target, translation);
      if (isShown(target)) onStored(translation);
      return reload(target);
    },
    onError: (error, { target }) => showError(target, error)
  });

  const autoMutation = useMutation({
    mutationFn: ({ target, locale }: {
      target: TranslatedResource;
      locale: ContentLocale;
    }) =>
      autoTranslateContentLocalization(
        target.type,
        target.id,
        locale,
        target.revision
      ),
    onSuccess: (translation, { target }) => store(target, translation),
    // A failure can mean that someone saved a translation meanwhile. The list
    // is read again before the next try, which then asks before overwriting.
    onSettled: (_translation, _error, { target }) => reload(target)
  });

  function save(locale: ContentLocale, fields: Record<string, string>) {
    if (saveMutation.isPending.value) return;
    actionError.value = "";
    saveMutation.mutate({ target: { ...resource() }, locale, fields });
  }

  function generationError(error: unknown) {
    return formatApiErrorMessage(error, t, t("localization.generationFailed"));
  }

  async function generate(locale: ContentLocale) {
    if (autoMutation.isPending.value) return;
    actionError.value = "";
    const replaces =
      translationsByLocale.value.has(locale) || hasDraft(locale);
    if (replaces && !confirmOverwrite()) return;
    const target = { ...resource() };
    try {
      const translation = await autoMutation.mutateAsync({ target, locale });
      if (isShown(target)) onStored(translation);
    } catch (error) {
      showError(target, generationError(error));
    }
  }

  /**
   * Translates, one after another, the locales that have no translation. It
   * goes on for the record it was started for when another one is opened.
   */
  async function generateMissing(locales: ContentLocale[]) {
    if (isGeneratingAll.value) return;
    const missing = locales.filter(
      (locale) => !translationsByLocale.value.has(locale)
    );
    if (missing.length === 0) return;
    const target = { ...resource() };
    actionError.value = "";
    failedLocales.value = [];
    const reasons = new Set<string>();

    generatingLocales.value = missing;
    for (const locale of missing) {
      try {
        await autoMutation.mutateAsync({ target, locale });
      } catch (error) {
        failedLocales.value = [...failedLocales.value, locale];
        reasons.add(generationError(error));
      }
    }
    generatingLocales.value = [];
    if (reasons.size > 0) {
      showError(
        target,
        [t("localization.someGenerationFailed"), ...reasons].join(" ")
      );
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

function listKey({ type, id }: TranslatedResource) {
  return ["content-localizations", type, id];
}
