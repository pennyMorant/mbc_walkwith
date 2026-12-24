import type { LifePost, LifePostStatus } from "@mbc/api-contracts";
import { computed, type Ref } from "vue";

import { useFormCheck } from "@/core/ui/use_form_check";

import {
  isLifePostCtaUrlValid,
  isLifePostScheduleValid,
  lifePostCtaProblems,
  type LifePostEditorForm,
  type LifePostSaveField
} from "../life_post_editor_models";

export function useLifePostEditorValidation(input: {
  form: LifePostEditorForm;
  selectedPost: Ref<LifePost | null>;
  t: (key: string) => string;
}) {
  const isScheduleValid = computed(() => isLifePostScheduleValid(input.form));
  const isCtaUrlValid = computed(() => isLifePostCtaUrlValid(input.form));
  // Save asks for a title, times in order and a complete http(s) action,
  // and leaves publishing to Publish: a post that is not yet published
  // cannot be saved as published.
  const saveCheck = useFormCheck<LifePostSaveField>(() => {
    const cta = lifePostCtaProblems(input.form);
    return {
      title: input.form.title.trim() ? null : input.t("form.required"),
      status:
        input.form.status !== "published" ||
        input.selectedPost.value?.status === "published"
          ? null
          : input.t("lifeField.publishWithButton"),
      endsAt: isScheduleValid.value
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
  const publishReadinessChecks = computed(() => [
    {
      label: input.t("Title"),
      detail: input.t("Title is required."),
      ok: input.form.title.trim().length > 0
    },
    {
      label: input.t("Body"),
      detail: input.t("Body is required before publishing."),
      ok: input.form.body.trim().length > 0
    },
    {
      label: input.t("Visibility"),
      detail: input.t("Published life posts must be public or members visible."),
      ok: ["public", "members"].includes(input.form.visibility)
    },
    {
      label: input.t("Schedule"),
      detail: input.t("End time must be after start time."),
      ok: isScheduleValid.value
    },
    {
      label: input.t("Action URL"),
      detail: input.t("Action URL must start with http or https."),
      ok: isCtaUrlValid.value
    }
  ]);
  const isPublishReady = computed(() =>
    publishReadinessChecks.value.every((check) => check.ok)
  );
  const statusForSave = computed<LifePostStatus | null>(() =>
    input.form.status === "published" ? null : input.form.status
  );

  return {
    saveCheck,
    publishReadinessChecks,
    isPublishReady,
    statusForSave
  };
}
