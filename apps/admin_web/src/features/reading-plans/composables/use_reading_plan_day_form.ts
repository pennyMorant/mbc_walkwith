import type { ReadingPlan, ReadingPlanDay } from "@mbc/api-contracts";
import { reactive, watch, type Ref } from "vue";

import { useFormCheck } from "@/core/ui/use_form_check";
import type { ReadingPlanDayForm } from "../reading_plan_form_payloads";
import {
  nextReadingPlanDayNumber,
  readingPlanCountMessage
} from "../reading_plan_ui_rules";

export function useReadingPlanDayForm(
  selectedPlan: Ref<ReadingPlan | null>,
  loadedDays: Ref<ReadingPlanDay[] | undefined>,
  t: (key: string) => string
) {
  const dayForm = reactive<ReadingPlanDayForm>(initialDayForm());
  const dayCheck = useFormCheck(() => ({
    dayNumber:
      dayForm.dayNumber <= (selectedPlan.value?.durationDays ?? 0)
        ? null
        : t("readingPlans.dayPastPlanEnd"),
    bookId: dayForm.bookId.trim() ? null : t("form.required"),
    chapter: readingPlanCountMessage(t, dayForm.chapter),
    startVerse: readingPlanCountMessage(t, dayForm.startVerse),
    endVerse: endVerseMessage()
  }));

  function endVerseMessage() {
    if (dayForm.endVerse >= dayForm.startVerse) return null;
    return String(dayForm.endVerse).trim() === ""
      ? t("form.required")
      : t("readingPlans.endVerseBeforeStart");
  }

  watch(loadedDays, (days) => syncNextDay(selectedPlan.value, days));

  function resetForPlan(plan: ReadingPlan) {
    Object.assign(dayForm, initialDayForm());
    dayCheck.reset();
    syncNextDay(plan, loadedDays.value);
  }

  function resetForNewPlan() {
    Object.assign(dayForm, initialDayForm());
    dayCheck.reset();
  }

  /** The next free day after the plan itself changed, such as its length. */
  function syncForPlan(plan: ReadingPlan) {
    syncNextDay(plan, loadedDays.value);
  }

  function clearTextAfterSave() {
    dayForm.title = "";
    dayForm.description = "";
    dayForm.referenceLabel = "";
    dayCheck.reset();
  }

  function syncNextDay(
    plan: ReadingPlan | null,
    days: ReadingPlanDay[] | undefined
  ) {
    if (!plan || !days || days.some((day) => day.planId !== plan.id)) {
      return;
    }
    dayForm.dayNumber = nextReadingPlanDayNumber(days, plan.durationDays);
  }

  return {
    clearTextAfterSave,
    dayCheck,
    dayForm,
    resetForNewPlan,
    resetForPlan,
    syncForPlan
  };
}

function initialDayForm(): ReadingPlanDayForm {
  return {
    dayNumber: 1,
    title: "",
    description: "",
    bookId: "",
    chapter: 1,
    startVerse: 1,
    endVerse: 1,
    referenceLabel: ""
  };
}
