import type { PublicLifePost } from "@mbc/api-contracts";

/**
 * The week's bulletin the Sunday hero shows: of the weekly bulletins and
 * Sunday posts read for that week, the highest priority, then the latest
 * start time, then the latest update.
 */
export function selectLatestBulletin<T extends PublicLifePost>(posts: T[]) {
  return (
    posts
      .filter(
        (post) => post.type === "weekly_bulletin" || post.type === "sunday"
      )
      .sort(compareLatestBulletin)[0] ?? null
  );
}

export const bulletinTypes = ["weekly_bulletin", "sunday"] as const;

function compareLatestBulletin(a: PublicLifePost, b: PublicLifePost) {
  if (a.sort !== b.sort) {
    return b.sort - a.sort;
  }
  const startsAt = compareOptionalDateDesc(a.startsAt, b.startsAt);
  return startsAt !== 0
    ? startsAt
    : compareOptionalDateDesc(a.updatedAt, b.updatedAt);
}

function compareOptionalDateDesc(a: string | null, b: string | null) {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return b.localeCompare(a);
}
