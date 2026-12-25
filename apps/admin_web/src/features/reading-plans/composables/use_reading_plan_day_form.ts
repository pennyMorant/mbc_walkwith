import type { ReadingPlan, ReadingPlanDay } from "@mbc/api-contracts";
import { computed, reactive, ref, watch, type Ref } from "vue";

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
  // The number the page filled in. It moves on to the next free day by
  // itself; a number the admin typed names the day being written and stays.
  const filledDayNumber = ref(dayForm.dayNumber);
  const dayNumberTyped = computed(
    () => dayForm.dayNumber !== filledDayNumber.value
  );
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
    resetForNewPlan();
    syncNextDay(plan, loadedDays.value);
  }

  function resetForNewPlan() {
    Object.assign(dayForm, initialDayForm());
    filledDayNumber.value = dayForm.dayNumber;
    dayCheck.reset();
  }

  /** The next free day after the plan itself changed, such as its length. */
  function syncForPlan(plan: ReadingPlan) {
    syncNextDay(plan, loadedDays.value);
  }

  /** After a day is saved the form goes on to the next free day. */
  function clearAfterSave() {
    filledDayNumber.value = dayForm.dayNumber;
    syncNextDay(selectedPlan.value, loadedDays.value);
    dayForm.title = "";
    dayForm.description = "";
    dayForm.referenceLabel = "";
    dayCheck.reset();
  }

  function syncNextDay(
    plan: ReadingPlan | null,
    days: ReadingPlanDay[] | undefined
  ) {
    if (
      dayNumberTyped.value ||
      !plan ||
      !days ||
      days.some((day) => day.planId !== plan.id)
    ) {
      return;
    }
    filledDayNumber.value = nextReadingPlanDayNumber(days, plan.durationDays);
    dayForm.dayNumber = filledDayNumber.value;
  }

  return {
    clearAfterSave,
    dayCheck,
    dayForm,
    dayNumberTyped,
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
