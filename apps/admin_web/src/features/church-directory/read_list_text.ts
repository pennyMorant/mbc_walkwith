import type { AppLocale } from "@/core/i18n/i18n";

/**
 * What a Chinese Excel writes "CSV" in where it does not write UTF-8. The
 * western one can be read as anything, so Chinese names in it would turn
 * into other letters unnoticed: such a file is refused.
 */
const olderEncodings: Partial<Record<AppLocale, string>> = {
  "zh-Hans": "gb18030",
  "zh-Hant": "big5"
};

/**
 * The text of a list a spreadsheet saved, or null for another kind of file,
 * such as the workbook itself. Excel often saves CSV in the encoding of the
 * computer's language, where Chinese names would otherwise come out broken.
 */
export function readListText(
  content: ArrayBuffer,
  locale: AppLocale,
  /** The file goes on: its last character may be cut. */
  isCut = false
): string | null {
  const bytes = new Uint8Array(content);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder("utf-16le").decode(bytes);
  }
  if (bytes.includes(0)) return null;
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes, {
      stream: isCut
    });
  } catch {
    // Not UTF-8: read it as that computer writes.
  }
  const older = olderEncodings[locale];
  if (!older) return null;
  try {
    return new TextDecoder(older, { fatal: true }).decode(
      bytes,
      { stream: isCut }
    );
  } catch {
    return null;
  }
}
