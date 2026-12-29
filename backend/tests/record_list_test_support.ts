import { randomUUID } from "node:crypto";
import { expect } from "vitest";

import type { ListPage } from "../src/shared/pagination/list_cursor.js";

export type FixtureRow = {
  id: string;
  at: string;
  /** Whether the list's filter keeps the row. */
  matches: boolean;
};

/**
 * Rows of a newest-first list: four that share their time, one of which the
 * filter leaves out, between a newer and an older one. They are written in
 * an id order that is neither the list's nor its reverse, so an order that
 * leaves ties to the store does not pass by chance.
 */
export function fixtureRows(): FixtureRow[] {
  const ids = Array.from({ length: 6 }, () => randomUUID()).sort();
  const row = (rank: number, at: string, matches = true) => ({
    id: ids[rank]!,
    at,
    matches
  });
  return [
    row(3, "2031-03-02T10:00:00.123Z"),
    row(1, "2031-03-01T10:00:00.000Z"),
    row(0, "2031-03-03T10:00:00.000Z"),
    row(5, "2031-03-02T10:00:00.123Z"),
    row(4, "2031-03-02T10:00:00.123Z", false),
    row(2, "2031-03-02T10:00:00.123Z")
  ];
}

/**
 * Walks the list with several page sizes and expects every matching row
 * once, newest first and the highest id first among rows sharing a time.
 * Rows of other tests, all older than the fixtures, are left out.
 */
export async function expectEveryRowOnce(
  rows: FixtureRow[],
  list: (query: {
    limit: number;
    cursor?: string;
  }) => Promise<ListPage<{ id: string }>>
) {
  const expected = rows
    .filter((row) => row.matches)
    .sort((a, b) =>
      a.at === b.at ? (a.id < b.id ? 1 : -1) : a.at < b.at ? 1 : -1
    )
    .map((row) => row.id);
  const ids = new Set(rows.map((row) => row.id));
  for (const limit of [1, 2, 3, 100]) {
    const seen: string[] = [];
    let cursor: string | undefined;
    do {
      const page = await list({ limit, ...(cursor ? { cursor } : {}) });
      expect(page.items.length).toBeLessThanOrEqual(limit);
      seen.push(
        ...page.items.map((item) => item.id).filter((id) => ids.has(id))
      );
      cursor = page.nextCursor ?? undefined;
    } while (cursor && cursor > "2031" && seen.length <= rows.length);
    expect(seen, `limit ${limit}`).toEqual(expected);
  }
}
