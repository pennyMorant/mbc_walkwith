import type {
  SermonDiscoveryFacets,
  SermonListQuery,
  SermonRecommendationQuery
} from "@mbc/api-contracts";
import {
  and,
  asc,
  desc,
  eq,
  exists,
  gte,
  inArray,
  isNotNull,
  like,
  lt,
  or,
  sql
} from "drizzle-orm";

import { containsText, escapeLikePattern } from "../../shared/db/contains_text.js";
import type { AppDb } from "../../shared/db/client.js";
import { afterListCursor } from "../../shared/db/list_cursor_filter.js";
import {
  decodeListCursor,
  nextListCursor
} from "../../shared/pagination/list_cursor.js";
import {
  sermonReferences,
  sermonTopics,
  sermonTranscripts,
  sermons
} from "../../shared/db/schema/sermons.js";

/**
 * A page of the sermon list, newest sermon date first and, within one date,
 * the larger id first; `nextCursor` names the page's last sermon.
 */
export async function listSermonDiscoveryRows(
  db: AppDb,
  query: SermonListQuery
) {
  const bookSermonIds = query.bookId
    ? await sermonIdsForBook(db, query.bookId)
    : null;
  const topicSermonIds = query.topic
    ? await sermonIdsForTopic(db, query.topic)
    : null;
  if (bookSermonIds?.length === 0 || topicSermonIds?.length === 0) {
    return { rows: [], nextCursor: null };
  }

  const filters = [
    query.status ? eq(sermons.status, query.status) : undefined,
    afterListCursor(
      sermons.sermonDate,
      sermons.id,
      query.cursor ? decodeListCursor(query.cursor) : null
    ),
    query.from ? gte(sermons.sermonDate, new Date(query.from)) : undefined,
    query.to ? lt(sermons.sermonDate, new Date(query.to)) : undefined,
    query.speaker ? eq(sermons.speaker, query.speaker) : undefined,
    query.series ? eq(sermons.series, query.series) : undefined,
    bookSermonIds ? inArray(sermons.id, bookSermonIds) : undefined,
    topicSermonIds ? inArray(sermons.id, topicSermonIds) : undefined,
    query.query ? sermonSearchFilter(db, query.query) : undefined
  ].filter((filter) => filter !== undefined);

  const rows = await db
    .select()
    .from(sermons)
    .where(filters.length > 0 ? and(...filters) : undefined)
    .orderBy(desc(sermons.sermonDate), desc(sermons.id))
    .limit(query.limit + 1);
  return {
    rows: rows.slice(0, query.limit),
    nextCursor: nextListCursor(rows, query.limit, (row) => ({
      at: row.sermonDate,
      id: row.id
    }))
  };
}

export async function rankedSermonRecommendationIds(
  db: AppDb,
  query: SermonRecommendationQuery
): Promise<string[]> {
  const score = recommendationScoreExpression(query);
  const referencePattern = query.chapter
    ? prefixPattern(`${query.bookId}.${query.chapter}`)
    : prefixPattern(query.bookId);
  const rows = await db
    .select({ id: sermons.id, score })
    .from(sermons)
    .innerJoin(sermonReferences, eq(sermonReferences.sermonId, sermons.id))
    .where(
      and(
        eq(sermons.status, "published"),
        like(sermonReferences.verseId, referencePattern)
      )
    )
    .groupBy(sermons.id, sermons.sermonDate)
    .orderBy(desc(score), desc(sermons.sermonDate), desc(sermons.id))
    .limit(query.limit);
  return rows.map((row) => row.id);
}

export async function readSermonDiscoveryFacets(
  db: AppDb
): Promise<SermonDiscoveryFacets> {
  const [speakerRows, seriesRows, topicRows] = await Promise.all([
    db
      .selectDistinct({ value: sermons.speaker })
      .from(sermons)
      .where(eq(sermons.status, "published"))
      .orderBy(asc(sermons.speaker)),
    db
      .selectDistinct({ value: sermons.series })
      .from(sermons)
      .where(and(eq(sermons.status, "published"), isNotNull(sermons.series)))
      .orderBy(asc(sermons.series)),
    db
      .selectDistinct({ value: sermonTopics.topic })
      .from(sermonTopics)
      .innerJoin(sermons, eq(sermons.id, sermonTopics.sermonId))
      .where(eq(sermons.status, "published"))
      .orderBy(asc(sermonTopics.topic))
  ]);
  return {
    speakers: speakerRows.map((row) => row.value),
    series: seriesRows.flatMap((row) => (row.value ? [row.value] : [])),
    topics: topicRows.map((row) => row.value)
  };
}

function sermonSearchFilter(db: AppDb, text: string) {
  return or(
    containsText(sermons.title, text),
    containsText(sermons.speaker, text),
    containsText(sermons.series, text),
    containsText(sermons.primaryReference, text),
    containsText(sermons.summary, text),
    exists(
      db
        .select({ sermonId: sermonTranscripts.sermonId })
        .from(sermonTranscripts)
        .where(
          and(
            eq(sermonTranscripts.sermonId, sermons.id),
            containsText(sermonTranscripts.text, text)
          )
        )
    ),
    exists(
      db
        .select({ sermonId: sermonTopics.sermonId })
        .from(sermonTopics)
        .where(
          and(
            eq(sermonTopics.sermonId, sermons.id),
            containsText(sermonTopics.topic, text)
          )
        )
    ),
    exists(
      db
        .select({ sermonId: sermonReferences.sermonId })
        .from(sermonReferences)
        .where(
          and(
            eq(sermonReferences.sermonId, sermons.id),
            or(
              containsText(sermonReferences.referenceText, text),
              containsText(sermonReferences.note, text)
            )
          )
        )
    )
  );
}

async function sermonIdsForBook(db: AppDb, bookId: string): Promise<string[]> {
  const rows = await db
    .select({ sermonId: sermonReferences.sermonId })
    .from(sermonReferences)
    .where(like(sermonReferences.verseId, prefixPattern(bookId)));
  return [...new Set(rows.map((row) => row.sermonId))];
}

async function sermonIdsForTopic(db: AppDb, topic: string): Promise<string[]> {
  const rows = await db
    .select({ sermonId: sermonTopics.sermonId })
    .from(sermonTopics)
    .where(eq(sermonTopics.topic, topic));
  return [...new Set(rows.map((row) => row.sermonId))];
}

function recommendationScoreExpression(query: SermonRecommendationQuery) {
  const chapterPattern = query.chapter
    ? prefixPattern(`${query.bookId}.${query.chapter}`)
    : null;
  if (query.verseId && chapterPattern) {
    return sql<number>`max(case
      when ${sermonReferences.verseId} = ${query.verseId} then 100
      when ${sermonReferences.verseId} like ${chapterPattern} then 70
      else 0
    end)`;
  }
  if (query.verseId) {
    return sql<number>`max(case
      when ${sermonReferences.verseId} = ${query.verseId} then 100
      else 40
    end)`;
  }
  if (chapterPattern) {
    return sql<number>`max(case
      when ${sermonReferences.verseId} like ${chapterPattern} then 70
      else 0
    end)`;
  }
  // An aggregate: Postgres reads a bare number in `order by` as a position.
  return sql<number>`max(40)`;
}

function prefixPattern(value: string): string {
  return `${escapeLikePattern(value)}.%`;
}
