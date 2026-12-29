import { imageFileProblem } from "@/core/media/image_file_check";

type Translate = (key: string) => string;

export const sermonAudioAccept =
  "audio/mpeg,audio/mp4,audio/aac,audio/wav,audio/x-m4a,audio/x-wav,.mp3,.m4a,.aac,.wav";
export const sermonTextAccept = ".txt,.md,text/plain,text/markdown";
export const sermonCoverAccept = "image/png,image/jpeg,image/webp";

const maxSermonAudioBytes = 250 * 1024 * 1024;
const audioTypes = new Set([
  "audio/aac",
  "audio/mp4",
  "audio/mpeg",
  "audio/wav",
  "audio/x-m4a",
  "audio/x-wav"
]);

/** Why an audio file cannot be uploaded, or null when it can. */
export function sermonAudioProblem(file: File, t: Translate) {
  if (file.size <= 0) return t("Audio file is empty.");
  if (file.size > maxSermonAudioBytes) return t("Audio file is too large.");
  if (file.type && !audioTypes.has(file.type)) {
    return t("Unsupported audio file type.");
  }
  return null;
}

/** Why a picture cannot be the cover, or null when it can. */
export function sermonCoverProblem(file: File, t: Translate) {
  const problem = imageFileProblem(file);
  return problem ? t(problem) : null;
}

/** What dropped files are: a sermon has one audio file, one text and one cover. */
export function sortSermonFiles(files: readonly File[]) {
  const audio = files.find(
    (file) => file.type.startsWith("audio/") || /\.(mp3|m4a|aac|wav)$/i.test(file.name)
  );
  const text = files.find(
    (file) => file.type.startsWith("text/") || /\.(txt|md)$/i.test(file.name)
  );
  const cover = files.find(
    (file) => file.type.startsWith("image/") || /\.(png|jpe?g|webp)$/i.test(file.name)
  );
  return {
    audio: audio ?? null,
    text: text ?? null,
    cover: cover ?? null,
    others: files.filter((file) => ![audio, text, cover].includes(file))
  };
}

export function formatSermonFileSize(bytes: number) {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  }
  return bytes >= 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${bytes} B`;
}

/** 2930 seconds as "48:50". */
export function formatSermonLength(seconds: number) {
  const parts = [Math.floor(seconds / 60) % 60, seconds % 60];
  const hours = Math.floor(seconds / 3600);
  if (hours > 0) parts.unshift(hours);
  return parts
    .map((part, index) => (index === 0 ? String(part) : String(part).padStart(2, "0")))
    .join(":");
}
