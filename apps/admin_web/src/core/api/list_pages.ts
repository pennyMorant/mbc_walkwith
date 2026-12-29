/** One page of an admin list (`docs/api_standards.md`, section 11). */
export type AdminListPage<Item> = { items: Item[]; nextCursor: string | null };

type LoadPage<Page> = (cursor?: string) => Promise<Page>;

/**
 * Every row of a list, for a picker or a roster the page searches itself: a
 * row left on a later page could not be picked or found. Rows without an
 * `id` need [idOf].
 */
export function loadAllAdminListPages<
  Page extends AdminListPage<{ id: string }>
>(loadPage: LoadPage<Page>): Promise<Page["items"]>;
export function loadAllAdminListPages<Page extends AdminListPage<unknown>>(
  loadPage: LoadPage<Page>,
  idOf: (item: Page["items"][number]) => string
): Promise<Page["items"]>;
export async function loadAllAdminListPages(
  loadPage: LoadPage<AdminListPage<unknown>>,
  idOf: (item: unknown) => string = (item) => (item as { id: string }).id
): Promise<unknown[]> {
  const items: unknown[] = [];
  const read = new Set<string>();
  let cursor: string | undefined;
  do {
    const page = await loadPage(cursor);
    items.push(...page.items);
    cursor = page.nextCursor ?? undefined;
    if (cursor && read.has(cursor)) {
      throw new Error("The list returned the same page twice.");
    }
    if (cursor) read.add(cursor);
  } while (cursor);
  return uniqueBy(items, idOf);
}

/** The rows without repeats, each where it came first. */
export function uniqueBy<Item>(
  items: Item[],
  idOf: (item: Item) => string
): Item[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const id = idOf(item);
    return !seen.has(id) && seen.add(id);
  });
}
