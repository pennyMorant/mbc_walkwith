import type { Sermon, SermonListQuery } from "@mbc/api-contracts";

/** Whether [sermon] is one the in-memory sermon list returns for [query]. */
export function matchesSermonQuery(sermon: Sermon, query: SermonListQuery) {
  if (query.status && sermon.status !== query.status) {
    return false;
  }
  if (query.speaker && sermon.speaker !== query.speaker) {
    return false;
  }
  if (query.series && sermon.series !== query.series) {
    return false;
  }
  if (query.topic && !sermon.topics.includes(query.topic)) {
    return false;
  }
  if (!sermonInRange(sermon, query.from, query.to)) {
    return false;
  }
  if (
    query.bookId &&
    !sermon.references.some((reference) =>
      reference.verseId.startsWith(`${query.bookId}.`)
    )
  ) {
    return false;
  }
  const normalizedQuery = query.query?.trim().toLowerCase();
  if (normalizedQuery) {
    const haystack = [
      sermon.title,
      sermon.speaker,
      sermon.series,
      ...sermon.topics,
      sermon.primaryReference,
      sermon.summary,
      sermon.transcript?.text,
      ...sermon.references.flatMap((reference) => [
        reference.reference,
        reference.note
      ])
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return haystack.includes(normalizedQuery);
  }
  return true;
}

function sermonInRange(
  sermon: Sermon,
  from: string | undefined,
  to: string | undefined
) {
  if (!from && !to) {
    return true;
  }
  const sermonDate = new Date(sermon.sermonDate);
  if (Number.isNaN(sermonDate.valueOf())) {
    return false;
  }
  if (from && sermonDate < new Date(from)) {
    return false;
  }
  if (to && sermonDate >= new Date(to)) {
    return false;
  }
  return true;
}
