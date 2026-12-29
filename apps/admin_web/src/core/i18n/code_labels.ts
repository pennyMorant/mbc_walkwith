/** Looks a message up by key, as `useI18n().t` does. */
export type Translate = (key: string) => string;

/**
 * The name for a code an API returns, looked up as `${prefix}.${value}` in
 * the feature's message file. Each feature keeps its own prefix, so
 * "pending" can read as 待审核 for a prayer and 待到岗 for a serving
 * check-in. A code without a name shows as written, so a new value is
 * visible rather than blank.
 */
export function codeLabel(t: Translate, prefix: string, value: string) {
  const key = `${prefix}.${value}`;
  const label = t(key);
  return label === key ? value : label;
}

/**
 * Like `codeLabel`, for codes the backend can add without the admin Web
 * knowing (audit actions, record types): a code without a name reads as a
 * sentence-case phrase ("sermon.update" reads "Sermon update").
 */
export function codeLabelOrPhrase(t: Translate, prefix: string, value: string) {
  const key = `${prefix}.${value}`;
  const label = t(key);
  return label === key ? readableCode(value) : label;
}

/** "sermon.update" reads "Sermon update"; "needs_follow_up" "Needs follow up". */
export function readableCode(code: string): string {
  const words = code.replace(/[._-]+/g, " ").replace(/\s+/g, " ").trim().toLowerCase();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : code;
}

/**
 * Select items naming each code; a filter's blank value reads "All". With
 * `allTitle`, the blank value reads that title instead, and is listed
 * first when the codes leave it out.
 */
export function codeLabelItems<T extends string>(
  t: Translate,
  prefix: string,
  values: readonly T[],
  allTitle?: string
): Array<{ title: string; value: T | "" }> {
  const items: Array<{ title: string; value: T | "" }> = values.map((value) => ({
    title: value ? codeLabel(t, prefix, value) : (allTitle ?? t("common.all")),
    value
  }));
  return allTitle !== undefined && !values.includes("" as T)
    ? [{ title: allTitle, value: "" }, ...items]
    : items;
}
