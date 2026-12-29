import type {
  ReadingPlan,
  ReadingPlanCreateRequest,
  ReadingPlanDay,
  ReadingPlanDayRequest,
  ReadingPlanStatus,
  ReadingPlanUpdateRequest
} from "@mbc/api-contracts";

import type { AppLocale } from "@/core/i18n/i18n";

import { passageName } from "./reading_plan_schedule";

/**
 * The plan editor's form. `clientRequestId` names one create submission: it
 * stays while the admin retries a failed or unanswered save, and a reset
 * form has a new one. Saving an existing plan does not send it.
 */
export type ReadingPlanForm = Omit<ReadingPlanCreateRequest, "status">;

export function createReadingPlanForm(): ReadingPlanForm {
  return {
    clientRequestId: crypto.randomUUID(),
    title: "",
    description: "",
    visibility: "public",
    locale: "zh-Hans",
    days: []
  };
}

export function fillReadingPlanForm(form: ReadingPlanForm, plan: ReadingPlan) {
  form.title = plan.title;
  form.description = plan.description;
  form.visibility = plan.visibility;
  form.locale = plan.locale;
}

/** A saved day as the form edits it: its place in the list is its number. */
export function dayRequests(days: ReadingPlanDay[]): ReadingPlanDayRequest[] {
  return days.map(({ title, description, references }) => ({
    title,
    description,
    references: references.map((reference) => ({ ...reference }))
  }));
}

export function readingPlanCreatePayload(
  form: ReadingPlanForm,
  status: "draft" | "published"
): ReadingPlanCreateRequest {
  return {
    clientRequestId: form.clientRequestId,
    ...copyFields(form),
    ...structureFields(form),
    status
  };
}

/** What a draft or paused plan sends; an assigned plan keeps its structure. */
export function readingPlanUpdatePayload(
  form: ReadingPlanForm,
  status: ReadingPlanStatus,
  structureLocked: boolean
): ReadingPlanUpdateRequest {
  return {
    ...copyFields(form),
    ...(structureLocked ? {} : structureFields(form)),
    status
  };
}

function copyFields(form: ReadingPlanForm) {
  return { title: form.title.trim(), description: form.description.trim() };
}

function structureFields(form: ReadingPlanForm) {
  return {
    visibility: form.visibility,
    locale: form.locale,
    // The App shows a passage by this name, in the plan's own language.
    days: form.days.map((day) => ({
      title: day.title.trim(),
      description: day.description.trim(),
      references: day.references.map((reference) => ({
        ...reference,
        referenceLabel: passageName(reference, form.locale as AppLocale)
      }))
    }))
  };
}
