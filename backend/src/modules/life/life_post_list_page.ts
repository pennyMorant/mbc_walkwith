import type { LifePost, LifePostSort } from "@mbc/api-contracts";

import type { ListPage } from "../../shared/pagination/list_cursor.js";

/**
 * Where a post sorts in a Life list. By default the highest priority comes
 * first, then the latest start; with `starts_at_asc` the earliest start,
 * then the highest priority. A post without a start comes after those with
 * one; then the latest update and the smaller id, so no two posts tie. Times
 * are ISO strings in whole milliseconds, the precision the cursor carries,
 * and ids compare in code-unit order, as Postgres orders uuids.
 */
export type LifePostListKey = {
  sort: number;
  startsAt: string | null;
  updatedAt: string;
  id: string;
};

const separator = "~";
const noStart = "none";

export function lifePostListKey(post: {
  sort: number;
  startsAt: Date | string | null;
  updatedAt: Date | string;
  id: string;
}): LifePostListKey {
  return {
    sort: post.sort,
    startsAt: post.startsAt ? new Date(post.startsAt).toISOString() : null,
    updatedAt: new Date(post.updatedAt).toISOString(),
    id: post.id
  };
}

/** The cursor that names the post at [key]. */
export function encodeLifePostListCursor(key: LifePostListKey): string {
  return [key.sort, key.startsAt ?? noStart, key.updatedAt, key.id].join(
    separator
  );
}

/** A cursor the request schema accepted (`lifePostListCursorSchema`). */
export function decodeLifePostListCursor(value: string): LifePostListKey {
  const [sort, startsAt, updatedAt, id] = value.split(separator);
  return {
    sort: Number(sort),
    startsAt: startsAt === noStart ? null : startsAt!,
    updatedAt: updatedAt!,
    id: id!
  };
}

/** The page of [posts] after the cursor, in list order, at most the limit. */
export function pageLifePosts(
  posts: LifePost[],
  query: {
    limit: number;
    cursor?: string | undefined;
    sort?: LifePostSort | undefined;
  }
): ListPage<LifePost> {
  const cursor = query.cursor ? decodeLifePostListCursor(query.cursor) : null;
  const ordered = posts
    .map((post) => ({ post, key: lifePostListKey(post) }))
    .sort((a, b) => compareLifePostListKeys(a.key, b.key, query.sort))
    .filter(
      ({ key }) =>
        cursor === null || compareLifePostListKeys(key, cursor, query.sort) > 0
    );
  const page = ordered.slice(0, query.limit);
  const last = page.at(-1);
  return {
    items: page.map(({ post }) => post),
    nextCursor:
      ordered.length > query.limit && last
        ? encodeLifePostListCursor(last.key)
        : null
  };
}

/** Negative when [a] comes before [b] in the list. */
function compareLifePostListKeys(
  a: LifePostListKey,
  b: LifePostListKey,
  sort: LifePostSort | undefined
) {
  const byPriority = b.sort - a.sort;
  return (
    (sort === "starts_at_asc"
      ? ascendingNoneLast(a.startsAt, b.startsAt) || byPriority
      : byPriority || descendingNoneLast(a.startsAt, b.startsAt)) ||
    ascending(b.updatedAt, a.updatedAt) ||
    ascending(a.id, b.id)
  );
}

function ascendingNoneLast(a: string | null, b: string | null) {
  if (a === null || b === null) return noneLast(a, b);
  return ascending(a, b);
}

function descendingNoneLast(a: string | null, b: string | null) {
  if (a === null || b === null) return noneLast(a, b);
  return ascending(b, a);
}

function noneLast(a: string | null, b: string | null) {
  return Number(a === null) - Number(b === null);
}

function ascending(a: string, b: string) {
  return a < b ? -1 : a > b ? 1 : 0;
}
