import type { LifePost } from "@mbc/api-contracts";

/**
 * How the in-memory Life post list orders posts and which posts touch a
 * date range, as the Postgres list query does. The member list merges its
 * public and members-only lists in the same order.
 */
export function compareLifePosts(a: LifePost, b: LifePost) {
  if (a.sort !== b.sort) {
    return b.sort - a.sort;
  }
  const startComparison = compareNullableIsoDesc(a.startsAt, b.startsAt);
  if (startComparison !== 0) {
    return startComparison;
  }
  return b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id);
}

export function compareLifePostsByStartAsc(a: LifePost, b: LifePost) {
  const startComparison = compareNullableIsoAsc(a.startsAt, b.startsAt);
  if (startComparison !== 0) {
    return startComparison;
  }
  if (a.sort !== b.sort) {
    return b.sort - a.sort;
  }
  return b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id);
}

function compareNullableIsoAsc(
  a: string | null | undefined,
  b: string | null | undefined
) {
  if (!a && !b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  return a.localeCompare(b);
}

function compareNullableIsoDesc(
  a: string | null | undefined,
  b: string | null | undefined
) {
  if (!a && !b) {
    return 0;
  }
  if (!a) {
    return 1;
  }
  if (!b) {
    return -1;
  }
  return b.localeCompare(a);
}

export function postTouchesRange(
  post: LifePost,
  from: string | undefined,
  to: string | undefined
) {
  if (!from && !to) {
    return true;
  }
  const postStart = dateValue(post.startsAt ?? post.updatedAt);
  if (!postStart) {
    return false;
  }
  const postEnd = dateValue(post.endsAt);
  if (from) {
    const rangeStart = new Date(from);
    if (postEnd ? postEnd <= rangeStart : postStart < rangeStart) {
      return false;
    }
  }
  if (to && postStart >= new Date(to)) {
    return false;
  }
  return true;
}

function dateValue(value: string | null | undefined) {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? null : date;
}
