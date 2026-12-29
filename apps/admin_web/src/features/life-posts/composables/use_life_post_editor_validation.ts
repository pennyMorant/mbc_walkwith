import { ref } from "vue";

import { useFormCheck } from "@/core/ui/use_form_check";

import {
  isLifePostScheduleValid,
  lifePostCtaProblems,
  type LifePostEditorForm,
  type LifePostSaveField
} from "../life_post_editor_models";

/**
 * What a post still needs, said under its fields: a title, times in order
 * and a complete http(s) action; to be published, or sent for review, also a
 * text.
 */
export function useLifePostEditorValidation(input: {
  form: LifePostEditorForm;
  t: (key: string) => string;
}) {
  const publishing = ref(false);
  const saveCheck = useFormCheck<LifePostSaveField>(() => {
    const cta = lifePostCtaProblems(input.form);
    return {
      title: input.form.title.trim() ? null : input.t("form.required"),
      body:
        !publishing.value || input.form.body.trim()
          ? null
          : input.t("form.required"),
      endsAt: isLifePostScheduleValid(input.form)
        ? null
        : input.t("End time must be after start time."),
      ctaLabel: cta.label ? input.t("form.required") : null,
      ctaUrl:
        cta.url === "missing"
          ? input.t("form.required")
          : cta.url === "notHttp"
            ? input.t("Action URL must start with http or https.")
            : null
    };
  });

  function check(forPublishing: boolean) {
    publishing.value = forPublishing;
    return saveCheck.check();
  }

  return { ...saveCheck, check };
}
