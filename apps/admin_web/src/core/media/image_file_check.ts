// A photo as the camera made it; it is made smaller before it is sent.
const maxImageBytes = 40 * 1024 * 1024;
// Sent as it is.
const maxGifBytes = 8 * 1024 * 1024;

/** The picture files an editor offers to choose. */
export const imageFileTypes = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif"
];

/** Why a chosen file cannot be uploaded, as an i18n key; null when it can. */
export function imageFileProblem(file: File): string | null {
  if (file.size <= 0) return "Image file is empty.";
  if (file.size > (file.type === "image/gif" ? maxGifBytes : maxImageBytes)) {
    return "Image file is too large.";
  }
  if (file.type && !imageFileTypes.includes(file.type)) {
    return "Unsupported image file type.";
  }
  return null;
}
