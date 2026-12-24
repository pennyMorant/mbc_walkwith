import type {
  EventRegistration,
  LifePost,
  MemberEventRegistrationListQuery
} from "@mbc/api-contracts";

/** One of a member's registrations with the post it is for. */
export type MemberEventRegistration = {
  post: LifePost;
  registration: EventRegistration;
};

export type MemberEventRegistrationPage = {
  items: MemberEventRegistration[];
  nextCursor: string | null;
};

const separator = "~";

/** A post members read: published, public or members-only. */
export function isMemberReadablePost(post: LifePost) {
  return (
    post.status === "published" &&
    (post.visibility === "public" || post.visibility === "members")
  );
}

/**
 * Where a registration sorts in the member's list, newest first: the event's
 * start time or, for a post without one, when the member registered, in
 * whole milliseconds as the cursor carries it; then the registration id.
 */
export function memberEventRegistrationSortAt({
  post,
  registration
}: MemberEventRegistration) {
  return new Date(post.startsAt ?? registration.createdAt).toISOString();
}

/** The cursor of the page after the last entry [sortAt]/[registrationId]. */
export function encodeMemberEventRegistrationCursor(
  sortAt: string,
  registrationId: string
) {
  return `${sortAt}${separator}${registrationId}`;
}

/** A cursor the request schema accepted (`<ISO time>~<uuid>`). */
export function decodeMemberEventRegistrationCursor(value: string) {
  const index = value.lastIndexOf(separator);
  return {
    sortAt: new Date(value.slice(0, index)).toISOString(),
    registrationId: value.slice(index + 1).toLowerCase()
  };
}

/**
 * The requested page of [entries]: in list order, after the cursor, at most
 * `limit`, with the cursor of the next page when more follow.
 */
export function pageMemberEventRegistrations(
  entries: MemberEventRegistration[],
  query: MemberEventRegistrationListQuery
): MemberEventRegistrationPage {
  const cursor = query.cursor
    ? decodeMemberEventRegistrationCursor(query.cursor)
    : null;
  const sorted = entries
    .map((entry) => ({
      entry,
      sortAt: memberEventRegistrationSortAt(entry),
      id: entry.registration.id.toLowerCase()
    }))
    .sort((a, b) =>
      a.sortAt === b.sortAt
        ? descending(a.id, b.id)
        : descending(a.sortAt, b.sortAt)
    )
    .filter(
      ({ sortAt, id }) =>
        cursor === null ||
        sortAt < cursor.sortAt ||
        (sortAt === cursor.sortAt && id < cursor.registrationId)
    );
  const page = sorted.slice(0, query.limit);
  const last = page.at(-1);
  return {
    items: page.map(({ entry }) => entry),
    nextCursor:
      sorted.length > query.limit && last
        ? encodeMemberEventRegistrationCursor(last.sortAt, last.id)
        : null
  };
}

// Code-unit order, as Postgres compares the ISO times and uuids.
function descending(a: string, b: string) {
  return a < b ? 1 : a > b ? -1 : 0;
}
