import type { ReadingPlanDayRequest, ScriptureReference } from "@mbc/api-contracts";

import { bibleBooks } from "@/core/i18n/bible_books";
import { lastVerseOf } from "@/core/i18n/bible_chapter_verses";
import type { AppLocale } from "@/core/i18n/i18n";

/** From one chapter of the Bible to another, read in `days` days. */
export type ReadingPlanRange = {
  fromBook: string;
  fromChapter: number;
  toBook: string;
  toChapter: number;
  days: number;
};

/** As the backend stores them (`readingPlanCreateRequestSchema`). */
export const maxPlanDays = 366;
const maxPassagesADay = 12;

type Chapter = { bookId: string; chapter: number };

const chapters: Chapter[] = bibleBooks("en").flatMap((book) =>
  Array.from({ length: book.chapters }, (_, index) => ({
    bookId: book.id,
    chapter: index + 1
  }))
);

function placeOf(bookId: string, chapter: number) {
  return chapters.findIndex(
    (item) => item.bookId === bookId && item.chapter === chapter
  );
}

export function emptyRange(): ReadingPlanRange {
  return { fromBook: "", fromChapter: 1, toBook: "", toChapter: 1, days: 1 };
}

export function chaptersIn(bookId: string) {
  return chapters.filter((item) => item.bookId === bookId).length;
}

/** How many chapters the range holds; 0 until it runs forward. */
export function chapterCount(range: ReadingPlanRange) {
  const from = placeOf(range.fromBook, range.fromChapter);
  const to = placeOf(range.toBook, range.toChapter);
  return from < 0 || to < from ? 0 : to - from + 1;
}

/** The fewest and the most days a range can be read in. */
export function dayLimits(count: number) {
  return {
    least: Math.ceil(count / maxPassagesADay),
    most: Math.min(count, maxPlanDays)
  };
}

export function wholeChapter(bookId: string, chapter: number): ScriptureReference {
  return {
    bookId,
    chapter,
    startVerse: 1,
    endVerse: lastVerseOf(bookId, chapter),
    referenceLabel: ""
  };
}

/**
 * The range's chapters over its days in order, whole chapters only; the
 * first days take one more when they do not divide evenly. Null when the
 * range cannot be read in that many days.
 */
export function layOutChapters(
  range: ReadingPlanRange
): ReadingPlanDayRequest[] | null {
  const count = chapterCount(range);
  const { least, most } = dayLimits(count);
  if (
    count === 0 ||
    !Number.isInteger(range.days) ||
    range.days < least ||
    range.days > most
  ) {
    return null;
  }
  const start = placeOf(range.fromBook, range.fromChapter);
  const each = Math.floor(count / range.days);
  const longer = count % range.days;
  let next = start;
  return Array.from({ length: range.days }, (_, index) => {
    const size = each + (index < longer ? 1 : 0);
    const today = chapters.slice(next, next + size);
    next += size;
    return {
      title: "",
      description: "",
      references: today.map((item) => wholeChapter(item.bookId, item.chapter))
    };
  });
}

/** The range a saved plan covers: its first passage to its last. */
export function rangeOfDays(days: ReadingPlanDayRequest[]): ReadingPlanRange {
  const first = days[0]?.references[0];
  const last = days.at(-1)?.references.at(-1);
  if (!first || !last) return emptyRange();
  return {
    fromBook: first.bookId,
    fromChapter: first.chapter,
    toBook: last.bookId,
    toChapter: last.chapter,
    days: days.length
  };
}

/** Whether nobody changed a day by hand: laying the range out gives the same. */
export function isLaidOut(days: ReadingPlanDayRequest[], range: ReadingPlanRange) {
  const text = (list: ReadingPlanDayRequest[] | null) =>
    JSON.stringify(
      list?.map((day) => [
        day.title,
        day.description,
        day.references.map(({ bookId, chapter, startVerse, endVerse }) => [
          bookId,
          chapter,
          startVerse,
          endVerse
        ])
      ])
    );
  return text(days) === text(layOutChapters(range));
}

/** "马可福音 1 章", "Mark 1", or with verses "Mark 1:1-8". */
export function passageName(
  passage: Omit<ScriptureReference, "referenceLabel">,
  locale: AppLocale
) {
  const { bookId, chapter, startVerse, endVerse } = passage;
  const book = bibleBooks(locale).find(({ id }) => id === bookId)?.name ?? bookId;
  if (startVerse === 1 && endVerse >= lastVerseOf(bookId, chapter)) {
    return locale.startsWith("zh") ? `${book} ${chapter} 章` : `${book} ${chapter}`;
  }
  const verses = endVerse > startVerse ? `${startVerse}-${endVerse}` : startVerse;
  return `${book} ${chapter}:${verses}`;
}
