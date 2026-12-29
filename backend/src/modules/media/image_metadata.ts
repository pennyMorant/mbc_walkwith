/**
 * The image without what a camera or an editor wrote beside the picture,
 * such as where a photo was taken. Only the picture's own parts are copied:
 * whatever else the file holds, also after the picture's end, is left out.
 * A JPEG keeps which way up it is.
 *
 * GIFs are stored as sent, comments included: cameras write none.
 */
export function withoutImageMetadata(image: Buffer, mimeType: string): Buffer {
  switch (mimeType) {
    case "image/jpeg":
      return cleanJpeg(image);
    case "image/png":
      return cleanPng(image);
    case "image/webp":
      return cleanWebp(image);
    default:
      return image;
  }
}

const jpegEnd = 0xd9;
const jpegScan = 0xda;

function cleanJpeg(image: Buffer): Buffer {
  const parts = [image.subarray(0, 2)];
  let at = 2;
  while (at + 1 < image.length) {
    if (image[at] !== 0xff) {
      // Stray bytes between parts: readers go on at the next marker.
      at = image.indexOf(0xff, at);
      if (at < 0) break;
      continue;
    }
    const marker = image[at + 1]!;
    if (marker === 0xff) {
      at += 1; // A fill byte.
      continue;
    }
    if (marker === jpegEnd) {
      parts.push(image.subarray(at, at + 2));
      break;
    }
    if (at + 4 > image.length) break;
    const end = at + 2 + image.readUInt16BE(at + 2);
    if (end < at + 4 || end > image.length) break;
    const segment = image.subarray(at, end);
    const kept = cleanJpegSegment(marker, segment);
    if (kept) parts.push(kept);
    at = end;
    if (marker === jpegScan) {
      const next = endOfScan(image, at);
      parts.push(image.subarray(at, next));
      at = next;
    }
  }
  return Buffer.concat(parts);
}

/** Where a scan's compressed data stops: the next marker that is not in it. */
function endOfScan(image: Buffer, start: number): number {
  for (let at = start; at + 1 < image.length; at += 1) {
    if (image[at] !== 0xff) continue;
    const next = image[at + 1]!;
    if (next !== 0x00 && next !== 0xff && (next < 0xd0 || next > 0xd7)) {
      return at;
    }
  }
  return image.length;
}

function cleanJpegSegment(marker: number, segment: Buffer): Buffer | null {
  if (marker === 0xe1) return orientationSegment(segment);
  // Colours: JFIF, an ICC profile and Adobe's transform.
  if (marker === 0xe0 || marker === 0xee) return segment;
  if (marker === 0xe2) {
    return segment.toString("latin1", 4, 15) === "ICC_PROFILE" ? segment : null;
  }
  const isApplicationData = marker >= 0xe0 && marker <= 0xef;
  const isComment = marker === 0xfe;
  return isApplicationData || isComment ? null : segment;
}

/** An Exif segment with nothing but the orientation, if it turns the photo. */
function orientationSegment(segment: Buffer): Buffer | null {
  const orientation = exifOrientation(segment.subarray(4));
  if (orientation === null || orientation === 1) return null;
  const exif = Buffer.from([
    0xff, 0xe1, 0x00, 0x22, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00, // Exif
    0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, 0x00, 0x01, // one entry
    0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, // orientation
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00
  ]);
  exif.writeUInt16BE(orientation, 28);
  return exif;
}

function exifOrientation(exif: Buffer): number | null {
  if (exif.toString("latin1", 0, 6) !== "Exif\0\0") return null;
  const tiff = exif.subarray(6);
  if (tiff.length < 8) return null;
  const little = tiff.toString("latin1", 0, 2) === "II";
  const read16 = (at: number) =>
    at + 2 > tiff.length ? 0 : little ? tiff.readUInt16LE(at) : tiff.readUInt16BE(at);
  const directory = little ? tiff.readUInt32LE(4) : tiff.readUInt32BE(4);
  const entries = read16(directory);
  for (let index = 0; index < entries; index += 1) {
    const entry = directory + 2 + index * 12;
    if (entry + 12 > tiff.length) return null;
    if (read16(entry) === 0x0112) {
      const value = read16(entry + 8);
      return value >= 1 && value <= 8 ? value : null;
    }
  }
  return null;
}

const pngMetadata = new Set(["eXIf", "tEXt", "zTXt", "iTXt", "tIME"]);

function cleanPng(image: Buffer): Buffer {
  const parts = [image.subarray(0, 8)];
  let at = 8;
  while (at + 12 <= image.length) {
    const end = at + 12 + image.readUInt32BE(at);
    if (end > image.length) break;
    const type = image.toString("latin1", at + 4, at + 8);
    if (!pngMetadata.has(type)) parts.push(image.subarray(at, end));
    if (type === "IEND") break;
    at = end;
  }
  return Buffer.concat(parts);
}

function cleanWebp(image: Buffer): Buffer {
  const parts = [Buffer.from(image.subarray(0, 12))];
  const fileEnd = Math.min(image.length, 8 + image.readUInt32LE(4));
  let at = 12;
  while (at + 8 <= fileEnd) {
    const size = image.readUInt32LE(at + 4);
    const end = at + 8 + size + (size % 2);
    if (end > fileEnd) break;
    const type = image.toString("latin1", at, at + 4);
    if (type !== "EXIF" && type !== "XMP ") {
      const chunk = Buffer.from(image.subarray(at, end));
      // The header chunk says which others the file has.
      if (type === "VP8X" && size > 0) chunk[8] = chunk[8]! & ~0x0c;
      parts.push(chunk);
    }
    at = end;
  }
  const cleaned = Buffer.concat(parts);
  cleaned.writeUInt32LE(cleaned.length - 8, 4);
  return cleaned;
}
