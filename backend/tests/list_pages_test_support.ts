import { randomUUID } from "node:crypto";
import { expect, it, vi } from "vitest";

import type { AuditLogInput } from "../src/modules/audit/audit.repository.js";
import type { AppDb } from "../src/shared/db/client.js";
import type { ListPage } from "../src/shared/pagination/list_cursor.js";

/** When each of a list's five rows was written: three in one millisecond. */
export const rowTimes = [
  "2031-03-01T10:00:00.000Z",
  "2031-03-02T10:00:00.000Z",
  "2031-03-02T10:00:00.000Z",
  "2031-03-02T10:00:00.000Z",
  "2031-03-03T10:00:00.000Z"
] as const;

/** The audit row of a change a test makes without an admin. */
export const auditedByTest = (): AuditLogInput => ({
  actorUserId: null,
  action: "test.list_pages",
  resourceType: "test",
  resourceId: "test"
});

export type ListedRow = { at: string; id: string };

type Read = (query: {
  limit: number;
  cursor?: string;
}) => Promise<ListPage<unknown>>;

export type PagedList<R> = {
  name: string;
  order?: "newest_first" | "oldest_first";
  /** Saves the list's five rows, and others its filter leaves out. */
  seed: (repository: R) => Promise<{ rows: ListedRow[]; read: Read }>;
  idOf?: (item: never) => string;
};

/** Runs [write] as if the clock showed [time]. */
export async function at<T>(time: string, write: () => Promise<T>): Promise<T> {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(time));
  try {
    return await write();
  } finally {
    vi.useRealTimers();
  }
}

/** Saves a row at each of [rowTimes], in turn. */
export async function writeRows(
  write: (time: string, index: number) => Promise<string>
): Promise<ListedRow[]> {
  const rows: ListedRow[] = [];
  for (const [index, time] of rowTimes.entries()) {
    rows.push({ at: time, id: await at(time, () => write(time, index)) });
  }
  return rows;
}

/**
 * Each list, followed page by page at several page sizes, gives every row
 * its filter keeps once, in the list's order, and ends.
 */
export function itPagesOnceThrough<R>(
  lists: PagedList<R>[],
  withRepository: (test: (repository: R) => Promise<void>) => Promise<void>
) {
  it.each(lists)("pages $name once through", (list) =>
    withRepository(async (repository) => {
      const { rows, read } = await list.seed(repository);
      const idOf = (list.idOf ?? ((item: { id: string }) => item.id)) as (
        item: unknown
      ) => string;
      const expected = inOrder(rows, list.order ?? "newest_first");
      for (const limit of [1, 2, rows.length]) {
        const ids: string[] = [];
        let cursor: string | undefined;
        for (let pages = 0; pages <= rows.length; pages += 1) {
          const page = await read({ limit, ...(cursor ? { cursor } : {}) });
          expect(page.items.length).toBeLessThanOrEqual(limit);
          ids.push(...page.items.map(idOf));
          cursor = page.nextCursor ?? undefined;
          if (!cursor) {
            break;
          }
        }
        expect(cursor, `limit ${limit}`).toBeUndefined();
        expect(ids, `limit ${limit}`).toEqual(expected);
      }
    })
  );
}

function inOrder(rows: ListedRow[], order: "newest_first" | "oldest_first") {
  const key = (row: ListedRow) => `${row.at} ${row.id}`;
  const ascending = [...rows].sort((a, b) => (key(a) < key(b) ? -1 : 1));
  return (
    order === "oldest_first" ? ascending : ascending.reverse()
  ).map((row) => row.id);
}

class RollBack extends Error {}

/** Runs [test] in a transaction that leaves nothing behind. */
export async function rolledBack(
  db: AppDb,
  test: (db: AppDb) => Promise<void>
) {
  await db
    .transaction(async (transaction) => {
      await test(transaction as unknown as AppDb);
      throw new RollBack();
    })
    .catch((error: unknown) => {
      if (!(error instanceof RollBack)) {
        throw error;
      }
    });
}

export const marker = () => `synthetic-${randomUUID()}`;
