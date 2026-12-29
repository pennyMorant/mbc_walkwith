import { and, eq, gt, lt, or, sql, type AnyColumn, type SQL } from "drizzle-orm";

import type { ListCursor, ListOrder } from "../pagination/list_cursor.js";
import type { TextListKey } from "../pagination/text_list_cursor.js";

/**
 * The rows after [cursor] in a list ordered by [time] descending, then [id]
 * descending (`shared/pagination/list_cursor.ts`): an earlier time, or the
 * same time and a smaller id. With [order] oldest first, both ascending, a
 * later time, or the same time and a larger id. The id compares as text in byte order, the
 * order of a uuid column, so a well-formed cursor whose id is no uuid gives
 * a page instead of failing the query.
 */
export function afterListCursor(
  time: AnyColumn,
  id: AnyColumn,
  cursor: ListCursor | null,
  order: ListOrder = "newest_first"
): SQL | undefined {
  if (!cursor) {
    return undefined;
  }
  const at = new Date(cursor.at);
  if (order === "oldest_first") {
    return or(
      gt(time, at),
      and(eq(time, at), sql`${id}::text collate "C" > ${cursor.id}`)
    );
  }
  return or(
    lt(time, at),
    and(eq(time, at), sql`${id}::text collate "C" < ${cursor.id}`)
  );
}

/** The order of a `text_list_cursor.ts` list: the text, then the id. */
export function textListOrder(text: AnyColumn, id: AnyColumn): SQL[] {
  return [byteOrder(text), byteOrder(id)];
}

/** The rows after [cursor] in a list ordered by `textListOrder`. */
export function afterTextListCursor(
  text: AnyColumn,
  id: AnyColumn,
  cursor: TextListKey | null
): SQL | undefined {
  if (!cursor) {
    return undefined;
  }
  return or(
    gt(byteOrder(text), cursor.text),
    and(eq(byteOrder(text), cursor.text), gt(byteOrder(id), cursor.id))
  );
}

// The same order whatever collation the database was created with.
function byteOrder(column: AnyColumn): SQL {
  return sql`${column}::text collate "C"`;
}
