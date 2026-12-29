// The longest side, in pixels, of the image a page shows and of its small
// copy for lists and photo walls.
const imageSide = 2048;
const previewSide = 640;
const quality = 0.85;

export type PreparedImage = {
  /** The image, then its small copy. */
  file: File;
  /** How many bytes at the end are the small copy; 0 without one. */
  previewBytes: number;
};

/**
 * Makes a chosen picture ready to upload: no larger than a page shows it,
 * without what the camera wrote beside it, such as where it was taken, and
 * with a small copy. A GIF stays as it is, since it may move, and so does a
 * file this browser cannot read, which the backend refuses with a reason.
 */
export async function prepareImage(
  file: File,
  { side = imageSide, preview: withPreview = true } = {}
): Promise<PreparedImage> {
  if (file.type === "image/gif" || typeof createImageBitmap !== "function") {
    return { file, previewBytes: 0 };
  }
  // Drawn the right way up, whichever way the camera was held.
  const picture = await createImageBitmap(file, {
    imageOrientation: "from-image"
  }).catch(() => null);
  if (!picture) return { file, previewBytes: 0 };
  try {
    const type = await outputType(file.type, picture);
    const image = await drawn(picture, side, type);
    if (!withPreview) {
      return { file: new File([image], file.name, { type }), previewBytes: 0 };
    }
    const preview = await drawn(picture, previewSide, type);
    return {
      file: new File([image, preview], file.name, { type }),
      previewBytes: preview.size
    };
  } finally {
    picture.close();
  }
}

/**
 * Photos stay JPEG. Other pictures become WebP, which keeps see-through
 * parts, or what stands in for it where the browser cannot write WebP.
 */
async function outputType(type: string, picture: ImageBitmap) {
  if (type === "image/jpeg") return type;
  const probe = await drawn(picture, 1, "image/webp");
  if (probe.type === "image/webp") return "image/webp";
  return isSeeThrough(picture) ? "image/png" : "image/jpeg";
}

/** How large a picture is drawn: its own size when that is within `side`. */
export function fittedSize(width: number, height: number, side: number) {
  const scale = Math.min(1, side / Math.max(width, height));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale))
  };
}

function canvasOf(picture: ImageBitmap, side: number) {
  const canvas = document.createElement("canvas");
  Object.assign(canvas, fittedSize(picture.width, picture.height, side));
  const context = canvas.getContext("2d")!;
  context.imageSmoothingQuality = "high";
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return { canvas, context };
}

function drawn(picture: ImageBitmap, side: number, type: string) {
  const { canvas } = canvasOf(picture, side);
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error("The picture was not drawn.")),
      type,
      quality
    )
  );
}

function isSeeThrough(picture: ImageBitmap) {
  const { canvas, context } = canvasOf(picture, 256);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  return data.some((value, index) => index % 4 === 3 && value < 255);
}
