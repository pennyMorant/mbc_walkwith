import { z } from "zod";

/** A cursor's time: ISO 8601 UTC in whole milliseconds. */
export const listCursorTimePattern =
  "\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z";

/** A cursor's row id: a uuid, or an in-memory id. */
export const listCursorIdPattern = "[A-Za-z0-9_-]{1,128}";

/**
 * A keyset list cursor, `<time>~<id>`: the `nextCursor` of the page before,
 * naming the last row that page returned by its sort time (ISO 8601 UTC, in
 * whole milliseconds) and its id. The next page holds the rows after that
 * one in the list's order: newest time first and, within one time, the
 * larger id first, or for a schedule the earliest time and smaller id
 * first. Clients pass it back unchanged and never build one.
 */
export const listCursorSchema = z
  .string()
  .trim()
  .regex(new RegExp(`^${listCursorTimePattern}~${listCursorIdPattern}$`))
  .refine((value) => isCanonicalIsoTime(value.slice(0, value.indexOf("~"))), {
    message: "The cursor names a time that does not exist."
  });

/**
 * A `listCursorSchema` cursor whose id is a uuid, for lists whose
 * repositories compare the id as one, or hold only uuid ids in memory too
 * (audit logs, notification deliveries, the member's event registrations,
 * members, care requests).
 */
export const uuidListCursorSchema = z
  .string()
  .trim()
  .regex(
    new RegExp(
      `^${listCursorTimePattern}~[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$`,
      "i"
    )
  )
  .refine((value) => isCanonicalIsoTime(value.slice(0, value.indexOf("~"))), {
    message: "The cursor names a time that does not exist."
  });

const percentEncodedPattern = "(?:[A-Za-z0-9._!*'()-]|%[0-9A-F]{2})";

/**
 * The cursor of a list ordered by a text, such as a name, ascending and then
 * by id, ascending: `<text>~<id>` of the last row, each percent-encoded. The
 * `nextCursor` of the page before; clients pass it back unchanged.
 */
export const textListCursorSchema = z
  .string()
  .regex(new RegExp(`^${percentEncodedPattern}*~${percentEncodedPattern}+$`))
  .refine(isStorableText, { message: "The cursor names no text." });

// Text a row can hold: valid UTF-8 without the null character.
function isStorableText(value: string) {
  try {
    return !decodeURIComponent(value).includes("\0");
  } catch {
    return false;
  }
}

/** Whether [value] is the ISO time `toISOString` writes for it. */
export function isCanonicalIsoTime(value: string) {
  const time = new Date(value);
  return !Number.isNaN(time.valueOf()) && time.toISOString() === value;
}
