/**
 * Whether an in-memory list's search finds a record by one of its fields,
 * as `containsText` over the same columns does in Postgres: the text is in
 * one field, whatever its case, not spread over two. Without a query every
 * record matches.
 */
export function matchesSearch(
  fields: readonly (string | null | undefined)[],
  query: string | undefined
): boolean {
  const text = query?.trim().toLowerCase();
  return (
    !text || fields.some((field) => field?.toLowerCase().includes(text))
  );
}
