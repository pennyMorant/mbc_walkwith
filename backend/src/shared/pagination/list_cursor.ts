/**
 * Keyset list pages, newest first: rows sort by a time, descending, then by
 * id, descending, so no two rows tie. A schedule reads oldest first instead:
 * the same key, both ascending (`ListOrder`). A page's `nextCursor` names its last
 * row (`<time>~<id>`, the request schema's `listCursorSchema`), and the next
 * page is the rows after that one. A row is never skipped or repeated when
 * others share its time.
 *
 * Times compare as ISO strings in whole milliseconds, the precision the
 * cursor carries, and ids in code-unit order, as Postgres orders uuids and
 * as `afterListCursor` compares them.
 */
export type ListCursor = {
  at: string;
  id: string;
};

/** Where a row sorts: its time and id. */
export type ListKey = {
  at: Date | string;
  id: string;
};

/** Newest first (time and id descending), or oldest first (both ascending). */
export type ListOrder = "newest_first" | "oldest_first";

export type ListPage<T> = {
  items: T[];
  nextCursor: string | null;
};

const separator = "~";

/** The cursor that names the row at [at] with [id]. */
export function encodeListCursor(at: Date | string, id: string): string {
  return `${new Date(at).toISOString()}${separator}${id}`;
}

/** A cursor the request schema accepted (`listCursorSchema`). */
export function decodeListCursor(value: string): ListCursor {
  const index = value.indexOf(separator);
  return {
    at: new Date(value.slice(0, index)).toISOString(),
    id: value.slice(index + 1)
  };
}

/**
 * The page of [rows] after [cursor], in list order, at most [limit], with the
 * cursor of the next page when more rows follow. [keyOf] gives a row's time
 * and id.
 */
export function pageAfterListCursor<T>(
  rows: T[],
  keyOf: (row: T) => ListKey,
  query: { limit: number; cursor?: string | null | undefined },
  order: ListOrder = "newest_first"
): ListPage<T> {
  const cursor = query.cursor ? decodeListCursor(query.cursor) : null;
  const compare = (a: ListCursor, b: ListCursor) =>
    order === "newest_first" ? compareListKeys(a, b) : compareListKeys(b, a);
  const ordered = rows
    .map((row) => ({ row, key: listKey(keyOf(row)) }))
    .sort((a, b) => compare(a.key, b.key))
    .filter(({ key }) => cursor === null || compare(key, cursor) > 0);
  const page = ordered.slice(0, query.limit);
  const last = page.at(-1);
  return {
    items: page.map(({ row }) => row),
    nextCursor:
      ordered.length > query.limit && last
        ? encodeListCursor(last.key.at, last.key.id)
        : null
  };
}

/**
 * The next-page cursor of a page read with one row more than [limit]: it
 * names the last row of the page, not the extra row after it.
 */
export function nextListCursor<T>(
  rows: T[],
  limit: number,
  keyOf: (row: T) => ListKey
): string | null {
  if (rows.length <= limit) {
    return null;
  }
  const key = keyOf(rows[limit - 1]!);
  return encodeListCursor(key.at, key.id);
}

/**
 * One page of rows read with one row more than [limit], each mapped by
 * [toItem], with the cursor of the next page.
 */
export function listPageFromRows<Row, Item>(
  rows: Row[],
  limit: number,
  keyOf: (row: Row) => ListKey,
  toItem: (row: Row) => Item
): ListPage<Item> {
  return {
    items: rows.slice(0, limit).map(toItem),
    nextCursor: nextListCursor(rows, limit, keyOf)
  };
}

/** The same page with each row as [convert] gives it. */
export function mapListPage<T, U>(
  page: ListPage<T>,
  convert: (row: T) => U
): ListPage<U> {
  return { items: page.items.map(convert), nextCursor: page.nextCursor };
}

function listKey(key: ListKey): ListCursor {
  return { at: new Date(key.at).toISOString(), id: key.id };
}

// Negative when [a] comes first: the later time, then the larger id.
function compareListKeys(a: ListCursor, b: ListCursor) {
  if (a.at !== b.at) {
    return a.at < b.at ? 1 : -1;
  }
  return a.id === b.id ? 0 : a.id < b.id ? 1 : -1;
}
