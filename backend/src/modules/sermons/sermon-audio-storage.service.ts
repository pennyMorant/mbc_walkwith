import { randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, stat, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";

import type { AppConfig } from "../../config/env.js";
import { appError, isAppError } from "../../shared/http/app-error.js";
import {
  localMediaUploadDir,
  resolveLocalStoredPath
} from "../media/local_media_path.js";
import {
  isMissingLocalFile,
  objectReadFailed
} from "../media/object_storage_read_errors.js";
import { S3SermonAudioStorageDriver } from "./sermon_audio_s3_storage.js";
import {
  objectDeleteFailed,
  objectNotFound,
  parseRange,
  safeFileName,
  type ReadAudioInput,
  type SaveAudioInput,
  type SermonAudioReadResult,
  type SermonAudioStorageDriver,
  type SermonAudioUpload,
  type StoredSermonAudio
} from "./sermon_audio_storage_support.js";

export type {
  SermonAudioReadResult,
  StoredSermonAudio
} from "./sermon_audio_storage_support.js";

const allowedAudioMimeTypes = new Set([
  "audio/aac",
  "audio/mp4",
  "audio/mpeg",
  "audio/wav",
  "audio/x-m4a",
  "audio/x-wav",
  "application/octet-stream"
]);

export type SermonAudioBufferResult = {
  buffer: Buffer;
  mimeType: string;
  sizeBytes: number;
};

export class SermonAudioStorageService {
  constructor(private readonly driver: SermonAudioStorageDriver) {}

  static fromConfig(config: AppConfig) {
    if (config.mediaStorageDriver === "s3") {
      return new SermonAudioStorageService(new S3SermonAudioStorageDriver(config));
    }
    return new SermonAudioStorageService(new LocalSermonAudioStorageDriver(config));
  }

  /**
   * The record an accepted file will have, with a path of its own: its
   * cleanup is scheduled before saveAudio stores it there.
   */
  planAudio(input: SermonAudioUpload): StoredSermonAudio {
    validateAudioInput(input);
    const mimeType = input.mimeType.split(";")[0]!.trim();
    return {
      storagePath: this.driver.newStoragePath({ ...input, mimeType }),
      url: `/v1/sermons/${input.sermonId}/audio`,
      fileName: input.fileName,
      mimeType,
      sizeBytes: input.buffer.length,
      uploadedAt: new Date()
    };
  }

  async saveAudio(
    sermonId: string,
    planned: StoredSermonAudio,
    buffer: Buffer
  ): Promise<void> {
    const { storagePath, mimeType } = planned;
    try {
      await this.driver.saveAudio({ storagePath, mimeType, buffer });
    } catch (error) {
      if (isAppError(error)) {
        throw error;
      }
      throw objectUploadFailed(sermonId, error);
    }
  }

  async deleteAudio(storagePath: string | null | undefined): Promise<void> {
    try {
      await this.driver.deleteAudio(storagePath);
    } catch (error) {
      if (isAppError(error) && error.code === "object_delete_failed") {
        throw error;
      }
      throw objectDeleteFailed("Audio object deletion failed.", error);
    }
  }

  readAudio(input: ReadAudioInput): Promise<SermonAudioReadResult> {
    return this.driver.readAudio(input);
  }

  async readAudioBuffer(input: {
    storagePath: string;
    mimeType: string;
  }): Promise<SermonAudioBufferResult> {
    const audio = await this.driver.readAudio({
      storagePath: input.storagePath,
      mimeType: input.mimeType,
      rangeHeader: undefined
    });
    const chunks: Buffer[] = [];
    for await (const chunk of audio.stream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    return {
      buffer: Buffer.concat(chunks),
      mimeType: audio.mimeType,
      sizeBytes: audio.sizeBytes
    };
  }
}

class LocalSermonAudioStorageDriver implements SermonAudioStorageDriver {
  private readonly uploadDir: string;

  constructor(config: AppConfig) {
    this.uploadDir = localMediaUploadDir(config, "sermon-audio");
  }

  newStoragePath(input: Omit<SermonAudioUpload, "buffer">) {
    const fileName = safeFileName(input.fileName, input.mimeType);
    return `local:${join(
      this.uploadDir,
      `${input.sermonId}-${randomUUID()}-${fileName}`
    )}`;
  }

  async saveAudio(input: SaveAudioInput): Promise<void> {
    const filePath = resolveLocalStoredPath(input.storagePath, this.uploadDir);
    if (!filePath) {
      throw new Error("Audio storage path is invalid.");
    }
    await mkdir(this.uploadDir, { recursive: true });
    await writeFile(filePath, input.buffer);
  }

  async deleteAudio(storagePath: string | null | undefined) {
    if (!storagePath) {
      return;
    }
    const filePath = resolveLocalStoredPath(storagePath, this.uploadDir);
    if (!filePath) {
      throw objectDeleteFailed("Audio storage path is invalid.", undefined, false);
    }
    try {
      await unlink(filePath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        throw error;
      }
    }
  }

  async readAudio(input: ReadAudioInput): Promise<SermonAudioReadResult> {
    const filePath = resolveLocalStoredPath(input.storagePath, this.uploadDir);
    if (!filePath) {
      throw objectNotFound("Audio storage path is invalid.", {
        storagePath: input.storagePath
      });
    }
    const fileStat = await stat(filePath).catch((error: unknown) => {
      if (isMissingLocalFile(error)) {
        throw objectNotFound("Audio object was not found.", {
          storagePath: input.storagePath
        });
      }
      throw objectReadFailed("local", error);
    });
    const sizeBytes = fileStat.size;
    const range = parseRange(input.rangeHeader, sizeBytes);
    return {
      stream: createReadStream(filePath, {
        start: range.start,
        end: range.end
      }),
      mimeType: input.mimeType,
      sizeBytes,
      rangeStart: range.start,
      rangeEnd: range.end,
      partial: range.partial
    };
  }
}

function validateAudioInput(input: SermonAudioUpload) {
  const mimeType = input.mimeType.split(";")[0]?.trim() ?? "";
  if (!allowedAudioMimeTypes.has(mimeType)) {
    throw objectUploadRejected(input.sermonId, "Unsupported audio file type.", {
      mimeType: input.mimeType
    });
  }
  if (input.buffer.length === 0) {
    throw objectUploadRejected(input.sermonId, "Audio file is empty.");
  }
}

// The uploaded file itself is unusable: the request has to change.
function objectUploadRejected(
  sermonId: string,
  message: string,
  details: Record<string, unknown> = {}
) {
  return appError({
    code: "object_upload_failed",
    category: "validation_error",
    sourceLayer: "capability",
    statusCode: 400,
    message,
    recoverable: true,
    retryable: false,
    evidence: { sermonId },
    nextAction: "review_request",
    details
  });
}

// The store failed to write an accepted file; `details` only reach the log.
function objectUploadFailed(sermonId: string, error: unknown) {
  return appError({
    code: "object_upload_failed",
    category: "external_dependency_failed",
    sourceLayer: "capability",
    statusCode: 503,
    message: "Audio upload failed.",
    recoverable: true,
    retryable: true,
    evidence: { sermonId },
    nextAction: "retry",
    details: error instanceof Error ? { message: error.message } : {}
  });
}
