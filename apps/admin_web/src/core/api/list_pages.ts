/** One page of an admin list (`docs/api_standards.md`, section 11). */
export type AdminListPage<Item> = { items: Item[]; nextCursor: string | null };

/** Every row of a list, for a picker that must offer all of them. */
export async function loadAllAdminListPages<Item extends { id: string }>(
  loadPage: (cursor: string | null) => Promise<AdminListPage<Item>>
): Promise<Item[]> {
  const items: Item[] = [];
  const read = new Set<string>();
  let cursor: string | null = null;
  do {
    const page: AdminListPage<Item> = await loadPage(cursor);
    items.push(...page.items);
    cursor = page.nextCursor;
    if (cursor !== null && read.has(cursor)) {
      throw new Error("The list returned the same page twice.");
    }
    if (cursor !== null) read.add(cursor);
  } while (cursor !== null);
  return uniqueById(items);
}

/** The rows without repeats, each where it came first. */
export function uniqueById<Item extends { id: string }>(items: Item[]): Item[] {
  const seen = new Set<string>();
  return items.filter((item) => !seen.has(item.id) && seen.add(item.id));
}
