import { basename, extname } from "node:path";

import { appError } from "../../shared/http/app-error.js";

export type StoredSermonAudio = {
  storagePath: string;
  url: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: Date;
};

export type SermonAudioReadResult = {
  stream: NodeJS.ReadableStream;
  mimeType: string;
  sizeBytes: number;
  rangeStart: number;
  rangeEnd: number;
  partial: boolean;
};

export type SermonAudioUpload = {
  sermonId: string;
  buffer: Buffer;
  fileName: string;
  mimeType: string;
};

export type SaveAudioInput = {
  storagePath: string;
  buffer: Buffer;
  mimeType: string;
};

export type ReadAudioInput = {
  storagePath: string;
  mimeType: string;
  rangeHeader: string | undefined;
};

export interface SermonAudioStorageDriver {
  // A path of its own for a new upload, known before it is stored: no two
  // uploads, not even of the same file at once, share an object.
  newStoragePath(input: Omit<SermonAudioUpload, "buffer">): string;
  saveAudio(input: SaveAudioInput): Promise<void>;
  deleteAudio(storagePath: string | null | undefined): Promise<void>;
  readAudio(input: ReadAudioInput): Promise<SermonAudioReadResult>;
}

export function objectNotFound(
  message: string,
  evidence: Record<string, unknown> = {}
) {
  return appError({
    code: "object_not_found",
    category: "not_found",
    sourceLayer: "capability",
    statusCode: 404,
    message,
    recoverable: true,
    retryable: false,
    evidence,
    nextAction: "refresh"
  });
}

export function objectDeleteFailed(
  message: string,
  error?: unknown,
  retryable = true
) {
  return appError({
    code: "object_delete_failed",
    category: retryable ? "external_dependency_failed" : "validation_error",
    sourceLayer: "capability",
    statusCode: retryable ? 503 : 400,
    message,
    recoverable: true,
    retryable,
    evidence: {},
    nextAction: retryable ? "retry" : "review_configuration",
    details: error instanceof Error ? { message: error.message } : {}
  });
}

export function safeFileName(fileName: string, mimeType: string) {
  const cleanBaseName = basename(fileName)
    .replaceAll(/[^a-zA-Z0-9._-]/g, "-")
    .replaceAll(/-+/g, "-")
    .slice(0, 120);
  if (cleanBaseName && extname(cleanBaseName)) {
    return cleanBaseName;
  }
  return `${cleanBaseName || "audio"}${extensionForMimeType(mimeType)}`;
}

function extensionForMimeType(mimeType: string) {
  if (mimeType === "audio/mpeg") {
    return ".mp3";
  }
  if (mimeType === "audio/mp4" || mimeType === "audio/x-m4a") {
    return ".m4a";
  }
  if (mimeType === "audio/aac") {
    return ".aac";
  }
  if (mimeType === "audio/wav" || mimeType === "audio/x-wav") {
    return ".wav";
  }
  return ".audio";
}

export function parseRange(rangeHeader: string | undefined, sizeBytes: number) {
  if (sizeBytes <= 0) {
    return { start: 0, end: 0, partial: false };
  }
  if (!rangeHeader?.startsWith("bytes=")) {
    return { start: 0, end: sizeBytes - 1, partial: false };
  }

  const rangeSpec = rangeHeader.replace("bytes=", "").trim();
  if (!rangeSpec || rangeSpec.includes(",")) {
    return { start: 0, end: sizeBytes - 1, partial: false };
  }
  const [startRaw = "", endRaw = ""] = rangeSpec.split("-");
  const hasStart = startRaw.trim().length > 0;
  const hasEnd = endRaw.trim().length > 0;

  if (!hasStart && hasEnd) {
    const suffixLength = Number.parseInt(endRaw, 10);
    if (!Number.isFinite(suffixLength) || suffixLength <= 0) {
      return { start: 0, end: sizeBytes - 1, partial: false };
    }
    const length = Math.min(suffixLength, sizeBytes);
    return {
      start: sizeBytes - length,
      end: sizeBytes - 1,
      partial: true
    };
  }

  const start = Number.parseInt(startRaw, 10);
  if (!hasStart || !Number.isFinite(start) || start < 0 || start >= sizeBytes) {
    return { start: 0, end: sizeBytes - 1, partial: false };
  }
  const end = hasEnd ? Number.parseInt(endRaw, 10) : sizeBytes - 1;
  if (!Number.isFinite(end) || end < start) {
    return { start: 0, end: sizeBytes - 1, partial: false };
  }
  return {
    start,
    end: Math.min(end, sizeBytes - 1),
    partial: true
  };
}
