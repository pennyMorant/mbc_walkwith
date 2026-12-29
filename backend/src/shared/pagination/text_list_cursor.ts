import type { ListPage } from "./list_cursor.js";

/**
 * Keyset pages of a list ordered by a text, such as a name, ascending, then
 * by id, ascending: the pages of `list_cursor.ts` for lists people read by
 * name. The cursor is `<text>~<id>` of the page's last row, each
 * percent-encoded (the request schema's `textListCursorSchema`).
 *
 * Texts and ids compare in byte order, as Postgres orders them under
 * `collate "C"` (`afterTextListCursor`).
 */
export type TextListKey = {
  text: string;
  id: string;
};

const separator = "~";

export function encodeTextListCursor(key: TextListKey): string {
  return `${encodePart(key.text)}${separator}${encodePart(key.id)}`;
}

/** A cursor the request schema accepted (`textListCursorSchema`). */
export function decodeTextListCursor(value: string): TextListKey {
  const index = value.indexOf(separator);
  return {
    text: decodeURIComponent(value.slice(0, index)),
    id: decodeURIComponent(value.slice(index + 1))
  };
}

/** The page of [rows] after the query's cursor, in list order. */
export function pageAfterTextListCursor<T>(
  rows: T[],
  keyOf: (row: T) => TextListKey,
  query: { limit: number; cursor?: string | undefined }
): ListPage<T> {
  const cursor = query.cursor ? decodeTextListCursor(query.cursor) : null;
  const following = rows
    .filter((row) => cursor === null || compareKeys(keyOf(row), cursor) > 0)
    .sort((a, b) => compareKeys(keyOf(a), keyOf(b)));
  return textListPageFromRows(following, query.limit, keyOf, (row) => row);
}

/**
 * One page of ordered rows, of which more than [limit] were read when more
 * follow, each mapped by [toItem], with the cursor of the next page.
 */
export function textListPageFromRows<Row, Item>(
  rows: Row[],
  limit: number,
  keyOf: (row: Row) => TextListKey,
  toItem: (row: Row) => Item
): ListPage<Item> {
  return {
    items: rows.slice(0, limit).map(toItem),
    nextCursor:
      rows.length > limit
        ? encodeTextListCursor(keyOf(rows[limit - 1]!))
        : null
  };
}

function compareKeys(a: TextListKey, b: TextListKey) {
  return compareBytes(a.text, b.text) || compareBytes(a.id, b.id);
}

function compareBytes(a: string, b: string) {
  return Buffer.compare(Buffer.from(a), Buffer.from(b));
}

// encodeURIComponent leaves the separator as it is.
function encodePart(value: string) {
  return encodeURIComponent(value).replaceAll(separator, "%7E");
}
