/**
 * Where to cut text at index at the latest without splitting a character:
 * half an emoji is no text, and the database refuses it in a JSON column.
 */
export function characterBoundary(text: string, index: number): number {
  return /^[\uD800-\uDBFF][\uDC00-\uDFFF]/.test(text.slice(index - 1, index + 1))
    ? index - 1
    : index;
}

/**
 * The start of a text on one line, no longer than maxLength with the "..."
 * that marks a cut.
 */
export function excerpt(value: string, maxLength: number): string {
  const line = value.replace(/\s+/g, " ").trim();
  return line.length > maxLength
    ? `${line.slice(0, characterBoundary(line, maxLength - 3))}...`
    : line;
}
