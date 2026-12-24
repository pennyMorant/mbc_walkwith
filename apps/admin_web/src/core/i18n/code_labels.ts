type Translate = (key: string) => string;

/**
 * The name for a code an API returns, looked up as `${prefix}.${value}` in
 * the feature's message file; a code without a name shows as written, so a
 * new value is visible rather than blank.
 */
export function codeLabel(t: Translate, prefix: string, value: string) {
  const key = `${prefix}.${value}`;
  const label = t(key);
  return label === key ? value : label;
}

/** Select items naming each code; a filter's blank value reads "All". */
export function codeLabelItems<T extends string>(
  t: Translate,
  prefix: string,
  values: readonly T[]
) {
  return values.map((value) => ({
    title: value ? codeLabel(t, prefix, value) : t("common.all"),
    value
  }));
}
