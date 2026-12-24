import type { PublicLandingResponse, SupportedLocale } from "@mbc/api-contracts";
import type { Ref } from "vue";
import { ref, watch, watchEffect } from "vue";

import { getPublicLanding } from "@/core/api/client";

export function useLandingContent(locale: Ref<SupportedLocale>) {
  const content = ref<PublicLandingResponse | null>(null);
  const hasError = ref(false);
  const isLoading = ref(false);
  let requestVersion = 0;

  async function load(nextLocale: SupportedLocale) {
    const currentRequest = ++requestVersion;
    isLoading.value = true;
    hasError.value = false;
    try {
      const nextContent = await getPublicLanding(nextLocale);
      if (currentRequest !== requestVersion) {
        return;
      }
      content.value = nextContent;
      hasError.value = false;
    } catch {
      if (currentRequest === requestVersion) {
        hasError.value = true;
      }
    } finally {
      if (currentRequest === requestVersion) {
        isLoading.value = false;
      }
    }
  }

  function retry() {
    return load(locale.value);
  }

  watch(locale, load, { immediate: true });

  // The page is in the language of the content on it: a switch that is still
  // loading or failed leaves the old content, and its language, in place.
  watchEffect(() => {
    document.documentElement.lang = content.value?.locale ?? locale.value;
  });

  return {
    content,
    hasError,
    isLoading,
    retry
  };
}
