import type { LifePost } from "@mbc/api-contracts";

/** Which posts touch a date range, as the Postgres list query has it. */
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
