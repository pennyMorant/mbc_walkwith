/**
 * One CSV cell. A text that a spreadsheet would run as a formula (visitors
 * type names, addresses and notes) starts with an apostrophe instead;
 * numbers stay numbers.
 */
export function csvCell(value: string | number) {
  const text =
    typeof value === "string" && /^[=+\-@\t\r]/.test(value)
      ? `'${value}`
      : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
