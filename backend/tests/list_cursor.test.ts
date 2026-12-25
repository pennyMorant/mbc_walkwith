import { describe, expect, it } from "vitest";

import {
  encodeListCursor,
  listPageFromRows,
  mapListPage,
  pageAfterListCursor,
  type ListOrder
} from "../src/shared/pagination/list_cursor.js";

type Row = { id: string; at: string };

const early = "2031-03-02T09:00:00.000Z";
const late = "2031-03-09T09:00:00.000Z";
const rows: Row[] = [
  { id: "b", at: early },
  { id: "d", at: late },
  { id: "a", at: early },
  // The same moment written without milliseconds, as a client may send it.
  { id: "c", at: "2031-03-02T09:00:00Z" }
];
const keyOf = (row: Row) => row;

function everyPage(order: ListOrder, limit: number) {
  const ids: string[] = [];
  let cursor: string | null = null;
  do {
    const page: { items: Row[]; nextCursor: string | null } =
      pageAfterListCursor(rows, keyOf, { limit, cursor }, order);
    ids.push(...page.items.map((row) => row.id));
    cursor = page.nextCursor;
  } while (cursor && ids.length <= rows.length);
  return ids;
}

describe("list cursor pages", () => {
  it.each([1, 2, 3, 4, 9])(
    "reads every row once in either order, %i at a time",
    (limit) => {
      expect(everyPage("newest_first", limit)).toEqual(["d", "c", "b", "a"]);
      expect(everyPage("oldest_first", limit)).toEqual(["a", "b", "c", "d"]);
    }
  );

  it("names the last row it returns when a query read one more", () => {
    const read = [rows[1]!, rows[0]!, rows[2]!];
    expect(listPageFromRows(read, 2, keyOf)).toEqual({
      items: [rows[1], rows[0]],
      nextCursor: encodeListCursor(early, "b")
    });
    expect(listPageFromRows(read, 3, keyOf)).toEqual({
      items: read,
      nextCursor: null
    });
    expect(
      mapListPage(listPageFromRows(read, 2, keyOf), (row) => row.id)
    ).toEqual({ items: ["d", "b"], nextCursor: encodeListCursor(early, "b") });
  });
});
