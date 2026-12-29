import { ilike, type SQL, type SQLWrapper } from "drizzle-orm";

/**
 * A case-insensitive search for text anywhere in the column. The text is
 * what a person typed, so its `%`, `_` and `\` stand for themselves.
 */
export function containsText(column: SQLWrapper, text: string): SQL {
  return ilike(column as Parameters<typeof ilike>[0], `%${escapeLikePattern(text)}%`);
}

/** Text for a `like` pattern in which every character stands for itself. */
export function escapeLikePattern(text: string) {
  return text.replace(/[\\%_]/g, (character) => `\\${character}`);
}
