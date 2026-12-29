/**
 * Lines of text as a letter-size PDF, as many pages as they need, in fonts
 * every reader has: Helvetica, and for lines with other than Latin letters
 * (Chinese names) Adobe's standard Chinese font, which readers substitute.
 * Everything written is ASCII, so string lengths are byte offsets.
 */
export function textPdf(lines: string[]) {
  const pages = chunk(lines, 36);
  const firstPageObject = 7;
  const pageObjectIds = pages.map((_, index) => firstPageObject + index * 2);
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${pageObjectIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type0 /BaseFont /STSong-Light-UniGB-UCS2-H /Encoding /UniGB-UCS2-H /DescendantFonts [5 0 R] >>",
    "<< /Type /Font /Subtype /CIDFontType0 /BaseFont /STSong-Light /CIDSystemInfo << /Registry (Adobe) /Ordering (GB1) /Supplement 4 >> /FontDescriptor 6 0 R /DW 1000 /W [1 95 500] >>",
    "<< /Type /FontDescriptor /FontName /STSong-Light /Flags 6 /FontBBox [-25 -254 1000 880] /ItalicAngle 0 /Ascent 880 /Descent -120 /CapHeight 880 /StemV 93 >>"
  ];
  for (const [index, pageLines] of pages.entries()) {
    const content = pageContent(pageLines);
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${pageObjectIds[index]! + 1} 0 R >>`,
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`
    );
  }
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (const [index, object] of objects.entries()) {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (const offset of offsets) {
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${
    objects.length + 1
  } /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return pdf;
}

function pageContent(lines: string[]) {
  return [
    "BT",
    "54 738 Td",
    ...lines.flatMap((line, index) => [
      ...(index === 0 ? [] : ["0 -18 Td"]),
      showText(line)
    ]),
    "ET"
  ].join("\n");
}

function showText(line: string) {
  if (/^[\x20-\x7e\xa0-\xff]*$/.test(line)) {
    const text = line
      .replace(/[\\()]/g, "\\$&")
      .replace(
        /[\xa0-\xff]/g,
        (character) => `\\${character.charCodeAt(0).toString(8)}`
      );
    return `/F1 10 Tf (${text}) Tj`;
  }
  // UCS-2 has no characters beyond the basic plane.
  const hex = [...line]
    .map((character) => (character.length > 1 ? "?" : character))
    .map((character) => character.charCodeAt(0).toString(16).padStart(4, "0"))
    .join("");
  return `/F2 10 Tf <${hex}> Tj`;
}

function chunk<T>(items: T[], size: number) {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks.length > 0 ? chunks : [[]];
}
