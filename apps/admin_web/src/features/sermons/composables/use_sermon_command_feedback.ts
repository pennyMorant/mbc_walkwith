import type { Sermon } from "@mbc/api-contracts";
import { computed, type Ref } from "vue";

import {
  formatApiErrorMessage,
  type ApiErrorTranslate
} from "@/core/api/api_errors";
import { sermonMutationTargetsSelection } from "../sermon_mutation_models";

type MutationFeedbackSource = {
  error: { value: unknown };
  variables: { value: unknown };
  reset: () => void;
};

/** Forgets failures told earlier; a command still running keeps its state. */
export function clearSermonFailures(mutations: MutationFeedbackSource[]) {
  for (const mutation of mutations) {
    if (mutation.error.value) mutation.reset();
  }
}

export function useSelectedSermonErrorMessage(
  selectedSermon: Ref<Sermon | null>,
  mutations: MutationFeedbackSource[],
  t: ApiErrorTranslate
) {
  return computed(() => {
    const error = mutations.find(
      (mutation) =>
        mutation.error.value &&
        sermonMutationTargetsSelection(
          selectedSermon.value,
          mutation.variables.value
        )
    )?.error.value;

    return formatApiErrorMessage(error ?? null, t);
  });
}
