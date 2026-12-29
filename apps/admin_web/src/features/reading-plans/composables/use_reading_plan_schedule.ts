import type { ReadingPlanDay } from "@mbc/api-contracts";
import { computed, ref } from "vue";

import { bibleBooks } from "@/core/i18n/bible_books";
import type { AppLocale } from "@/core/i18n/i18n";
import { useFollowedTitle } from "@/core/ui/use_followed_title";

import { dayRequests, type ReadingPlanForm } from "../reading_plan_form";
import {
  chapterCount,
  chaptersIn,
  dayLimits,
  emptyRange,
  isLaidOut,
  layOutChapters,
  rangeOfDays,
  type ReadingPlanRange
} from "../reading_plan_schedule";

/**
 * A plan's days, laid out from the chapters it runs through. A new range
 * lays them out again by itself until a day was changed by hand; then the
 * admin is asked first (`waiting`), since that would undo the change.
 */
export function useReadingPlanSchedule(
  form: ReadingPlanForm,
  t: (key: string) => string
) {
  const range = ref<ReadingPlanRange>(emptyRange());
  /** The range the days in the form were laid out from. */
  const laidOut = ref<ReadingPlanRange>(emptyRange());
  const followTitle = useFollowedTitle(ref(form));

  const rangeChanged = computed(
    () =>
      form.days.length === 0 ||
      JSON.stringify(range.value) !== JSON.stringify(laidOut.value)
  );
  const changedByHand = computed(
    () => form.days.length > 0 && !isLaidOut(form.days, laidOut.value)
  );
  const rangeMessage = computed(() => {
    if (!rangeChanged.value) return null;
    if (!range.value.fromBook || !range.value.toBook) return t("form.choose");
    return chapterCount(range.value) === 0 ? t("readingPlans.rangeOrder") : null;
  });
  const limitMessage = computed(() => {
    if (!rangeChanged.value || rangeMessage.value) return null;
    const { least, most } = dayLimits(chapterCount(range.value));
    const { days } = range.value;
    if (!Number.isInteger(days) || days < least) {
      return t("readingPlans.tooFewDays").replace("{count}", String(least));
    }
    return days > most
      ? t("readingPlans.tooManyDays").replace("{count}", String(most))
      : null;
  });
  /** A new range that would undo days changed by hand. */
  const waiting = computed(
    () =>
      rangeChanged.value &&
      changedByHand.value &&
      !rangeMessage.value &&
      !limitMessage.value
  );
  const daysMessage = computed(
    () => limitMessage.value ?? (waiting.value ? t("readingPlans.layOutFirst") : null)
  );

  function changeRange(change: Partial<ReadingPlanRange>) {
    const before = range.value;
    const byHand = changedByHand.value;
    const after = { ...before, ...change };
    if (change.fromBook) {
      after.fromChapter = 1;
      const wholeBook =
        !before.toBook ||
        (before.toBook === before.fromBook &&
          before.toChapter === chaptersIn(before.toBook));
      if (wholeBook) after.toBook = change.fromBook;
      if (wholeBook) after.toChapter = chaptersIn(change.fromBook);
    }
    if (change.toBook) after.toChapter = chaptersIn(change.toBook);
    // A chapter a day until the admin asks for another number of days.
    if (change.days === undefined && (!before.toBook || before.days === chapterCount(before))) {
      const { most } = dayLimits(chapterCount(after));
      after.days = Math.max(1, most);
    }
    range.value = after;
    if (!byHand) layOut();
  }

  function layOut() {
    const days = layOutChapters(range.value);
    if (!days) return;
    form.days = days;
    laidOut.value = { ...range.value };
    followTitle(rangeTitle());
  }

  function rangeTitle() {
    const { fromBook, toBook, days } = range.value;
    const books = bibleBooks(form.locale as AppLocale);
    const name = (id: string) => books.find((book) => book.id === id)?.name ?? "";
    return t("readingPlans.rangeTitle")
      .replace("{books}", fromBook === toBook ? name(fromBook) : `${name(fromBook)} – ${name(toBook)}`)
      .replace("{days}", String(days));
  }

  function fill(days: ReadingPlanDay[]) {
    form.days = dayRequests(days);
    range.value = rangeOfDays(form.days);
    laidOut.value = { ...range.value };
  }

  return { changeRange, daysMessage, fill, layOut, range, rangeMessage, waiting };
}
