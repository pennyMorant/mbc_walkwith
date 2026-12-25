import type { LifePostSort } from "@mbc/api-contracts";
import { and, asc, desc, eq, gt, isNull, lt, or, sql, type SQL } from "drizzle-orm";

import { publicPosts } from "../../shared/db/schema/life.js";
import type { LifePostListKey } from "./life_post_list_page.js";

/** The order of `life_post_list_page.ts` in Postgres. */
export function lifePostListOrder(sort: LifePostSort | undefined): SQL[] {
  const byPriority = desc(publicPosts.sort);
  const byChange = [desc(publicPosts.updatedAt), asc(publicPosts.id)];
  return sort === "starts_at_asc"
    ? [sql`${publicPosts.startsAt} asc nulls last`, byPriority, ...byChange]
    : [byPriority, sql`${publicPosts.startsAt} desc nulls last`, ...byChange];
}

/**
 * The posts after [cursor] in that order. The id compares as text in byte
 * order, the uuid column's order, so a well-formed cursor whose id is no
 * uuid gives a page instead of failing the query.
 */
export function afterLifePostListCursor(
  cursor: LifePostListKey,
  sort: LifePostSort | undefined
): SQL | undefined {
  const updatedAt = new Date(cursor.updatedAt);
  const later = or(
    lt(publicPosts.updatedAt, updatedAt),
    and(
      eq(publicPosts.updatedAt, updatedAt),
      sql`${publicPosts.id}::text collate "C" > ${cursor.id}`
    )
  );
  const afterPriority = (rest: SQL | undefined) =>
    or(
      lt(publicPosts.sort, cursor.sort),
      and(eq(publicPosts.sort, cursor.sort), rest)
    );
  // Posts without a start come last, so after one of them only its equals.
  const afterStart = (rest: SQL | undefined) => {
    if (cursor.startsAt === null) {
      return and(isNull(publicPosts.startsAt), rest);
    }
    const startsAt = new Date(cursor.startsAt);
    return or(
      sort === "starts_at_asc"
        ? gt(publicPosts.startsAt, startsAt)
        : lt(publicPosts.startsAt, startsAt),
      isNull(publicPosts.startsAt),
      and(eq(publicPosts.startsAt, startsAt), rest)
    );
  };
  return sort === "starts_at_asc"
    ? afterStart(afterPriority(later))
    : afterPriority(afterStart(later));
}
