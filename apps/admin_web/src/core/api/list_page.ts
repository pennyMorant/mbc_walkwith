/** One page of a list, and the cursor of the page after it, if any. */
export type ListPage<T> = { items: T[]; nextCursor: string | null };

/**
 * Every row of a list the API gives a page at a time, for a picker or a
 * roster the page searches itself: a row left on a later page could not be
 * picked or found.
 */
export async function loadAllPages<T>(
  readPage: (cursor?: string) => Promise<ListPage<T>>
): Promise<T[]> {
  const rows: T[] = [];
  let cursor: string | undefined;
  while (true) {
    const page = await readPage(cursor);
    rows.push(...page.items);
    if (!page.nextCursor) return rows;
    if (page.nextCursor === cursor) {
      throw new Error("A list page points to itself as the next page.");
    }
    cursor = page.nextCursor;
  }
}
