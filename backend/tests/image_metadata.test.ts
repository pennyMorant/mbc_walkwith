import { describe, expect, it } from "vitest";

import { withoutImageMetadata } from "../src/modules/media/image_metadata.js";

const place = "GPS 34.1361 -117.8653";

function jpegSegment(marker: number, content: Buffer) {
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(content.length + 2, 2);
  return Buffer.concat([head, content]);
}

function exif(orientation: number, little: boolean) {
  const tiff = Buffer.alloc(26);
  tiff.write(little ? "II" : "MM", 0, "latin1");
  const write16 = (value: number, at: number) =>
    little ? tiff.writeUInt16LE(value, at) : tiff.writeUInt16BE(value, at);
  const write32 = (value: number, at: number) =>
    little ? tiff.writeUInt32LE(value, at) : tiff.writeUInt32BE(value, at);
  write16(42, 2);
  write32(8, 4);
  write16(1, 8);
  write16(0x0112, 10);
  write16(3, 12);
  write32(1, 14);
  write16(orientation, 18);
  return Buffer.concat([Buffer.from("Exif\0\0"), tiff, Buffer.from(place)]);
}

const start = Buffer.from([0xff, 0xd8]);
const end = Buffer.from([0xff, 0xd9]);
const jfif = jpegSegment(0xe0, Buffer.from("JFIF\0data"));
const table = jpegSegment(0xdb, Buffer.from([1, 2, 3]));
// Compressed data with an escaped 0xff and a restart marker, twice.
const scan = Buffer.concat([
  jpegSegment(0xda, Buffer.from([1])),
  Buffer.from([9, 0xff, 0x00, 8, 0xff, 0xd0, 7])
]);

describe("withoutImageMetadata", () => {
  it("reads on after stray bytes between a JPEG's parts", () => {
    const photo = Buffer.concat([start, jfif, Buffer.from([0, 0]), table, scan, end]);
    expect(withoutImageMetadata(photo, "image/jpeg")).toEqual(
      Buffer.concat([start, jfif, table, scan, end])
    );
  });

  it("keeps a JPEG's picture and leaves out where it was taken", () => {
    const photo = Buffer.concat([
      start,
      jfif,
      jpegSegment(0xe1, exif(1, true)),
      jpegSegment(0xe1, Buffer.from(`http://ns.adobe.com/xap/1.0/\0${place}`)),
      jpegSegment(0xe2, Buffer.from("ICC_PROFILE\0colours")),
      jpegSegment(0xe2, Buffer.from(`MPF\0${place}`)),
      jpegSegment(0xed, Buffer.from(place)),
      jpegSegment(0xfe, Buffer.from(place)),
      table,
      scan,
      jpegSegment(0xfe, Buffer.from(place)),
      scan,
      end,
      // A phone's moving picture after the photo.
      Buffer.from(place)
    ]);
    expect(withoutImageMetadata(photo, "image/jpeg")).toEqual(
      Buffer.concat([
        start,
        jfif,
        jpegSegment(0xe2, Buffer.from("ICC_PROFILE\0colours")),
        table,
        scan,
        scan,
        end
      ])
    );
  });

  it.each([true, false])("keeps which way up a JPEG is (little endian: %s)", (little) => {
    const photo = Buffer.concat([start, jpegSegment(0xe1, exif(6, little)), scan, end]);
    const cleaned = withoutImageMetadata(photo, "image/jpeg");
    expect(cleaned.includes("GPS")).toBe(false);
    // Reading the orientation back gives the same segment again.
    expect(withoutImageMetadata(cleaned, "image/jpeg")).toEqual(cleaned);
    expect(cleaned.length).toBe(2 + 36 + scan.length + 2);
    expect(cleaned.readUInt16BE(2 + 28)).toBe(6);
  });

  it("drops the notes of a PNG and what follows it", () => {
    const chunk = (type: string, content: string) => {
      const size = Buffer.alloc(4);
      size.writeUInt32BE(content.length);
      return Buffer.concat([size, Buffer.from(type + content), Buffer.alloc(4)]);
    };
    const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const picture = [chunk("IHDR", "head"), chunk("IDAT", "pixels")];
    expect(
      withoutImageMetadata(
        Buffer.concat([
          signature,
          ...picture,
          chunk("eXIf", place),
          chunk("iTXt", place),
          chunk("IEND", ""),
          Buffer.from(place)
        ]),
        "image/png"
      )
    ).toEqual(Buffer.concat([signature, ...picture, chunk("IEND", "")]));
  });

  it("drops the notes of a WebP and says so in its header", () => {
    const chunk = (type: string, content: Buffer) => {
      const size = Buffer.alloc(4);
      size.writeUInt32LE(content.length);
      return Buffer.concat([
        Buffer.from(type),
        size,
        content,
        Buffer.alloc(content.length % 2)
      ]);
    };
    const file = (chunks: Buffer[]) => {
      const body = Buffer.concat([Buffer.from("WEBP"), ...chunks]);
      const size = Buffer.alloc(4);
      size.writeUInt32LE(body.length);
      return Buffer.concat([Buffer.from("RIFF"), size, body]);
    };
    const header = (flags: number) =>
      chunk("VP8X", Buffer.from([flags, 0, 0, 0, 1, 0, 0, 1, 0, 0]));
    const pixels = chunk("VP8 ", Buffer.from([1, 2, 3]));
    expect(
      withoutImageMetadata(
        Buffer.concat([
          file([
            header(0x1c),
            pixels,
            chunk("EXIF", Buffer.from(place)),
            chunk("XMP ", Buffer.from(place))
          ]),
          Buffer.from(place)
        ]),
        "image/webp"
      )
    ).toEqual(file([header(0x10), pixels]));
  });

  it("keeps nothing it cannot read as a picture", () => {
    for (const type of ["image/jpeg", "image/png"]) {
      const head =
        type === "image/jpeg"
          ? start
          : Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      expect(
        withoutImageMetadata(Buffer.concat([head, Buffer.from(place)]), type)
      ).toEqual(head);
    }
  });
});
