import type {
  SermonAudioCleanupListQuery,
  SermonAudioCleanupTask
} from "@mbc/api-contracts";

import { isAppError } from "../../shared/http/app-error.js";
import type {
  AuditLogBuilder,
  AuditLogWriter
} from "../audit/audit.repository.js";
import type { SermonAudioStorageService } from "./sermon-audio-storage.service.js";
import { sermonAudioCleanupRetryAudit } from "./sermon_audit.js";
import type {
  ScheduleSermonAudioCleanupInput,
  SermonAudioCleanupRepository,
  SermonAudioCleanupTaskRecord
} from "./sermon_audio_cleanup.repository.js";

export class SermonAudioCleanupService {
  constructor(
    private readonly repository: SermonAudioCleanupRepository,
    private readonly storage: SermonAudioStorageService,
    private readonly audit: AuditLogWriter
  ) {}

  list(query: SermonAudioCleanupListQuery) {
    return this.repository.list(query);
  }

  getById(id: string) {
    return this.repository.getById(id);
  }

  schedule(input: ScheduleSermonAudioCleanupInput) {
    return this.repository.schedule(input);
  }

  async processByStoragePath(
    storagePath: string
  ): Promise<SermonAudioCleanupTask | null> {
    const task = await this.repository.getByStoragePath(storagePath);
    return task ? this.process(task.id) : null;
  }

  async processBestEffortByStoragePath(
    storagePath: string
  ): Promise<SermonAudioCleanupTask | null> {
    try {
      return await this.processByStoragePath(storagePath);
    } catch {
      return null;
    }
  }

  /**
   * An admin's retry, audited. The attempt's record and its audit row
   * commit together; the object deletion before them is idempotent, so a
   * retry after a failed audit deletes again and records the attempt once.
   * A finished task is not attempted again, but the retry is still audited.
   */
  async retry(
    id: string,
    actorUserId: string | null
  ): Promise<SermonAudioCleanupTask | null> {
    const task = await this.repository.getById(id);
    if (!task) {
      return null;
    }
    const audit = (after: SermonAudioCleanupTaskRecord) =>
      sermonAudioCleanupRetryAudit(actorUserId, task, after);
    if (task.status === "succeeded") {
      await this.audit.record(audit(task));
      return toPublicTask(task);
    }
    return this.attempt(task, audit);
  }

  private async process(id: string): Promise<SermonAudioCleanupTask | null> {
    const task = await this.repository.getById(id);
    if (!task) {
      return null;
    }
    if (task.status === "succeeded") {
      return toPublicTask(task);
    }
    return this.attempt(task);
  }

  // Deletes the object, then records how that went. Only a storage failure
  // is recorded as a failed attempt; a failure to record propagates.
  private async attempt(
    task: SermonAudioCleanupTaskRecord,
    audit?: AuditLogBuilder<SermonAudioCleanupTaskRecord>
  ): Promise<SermonAudioCleanupTask | null> {
    const result = await this.storage.deleteAudio(task.storagePath).then(
      () => ({ succeeded: true, error: null }),
      (error: unknown) => ({ succeeded: false, error: safeCleanupError(error) })
    );
    const completed = await this.repository.completeAttempt(
      task.id,
      result,
      audit
    );
    return completed ? toPublicTask(completed) : null;
  }
}

function safeCleanupError(error: unknown): string {
  if (isAppError(error)) {
    return `${error.code}: ${error.message}`;
  }
  return "object_delete_failed: Audio object deletion failed.";
}

function toPublicTask(task: SermonAudioCleanupTaskRecord): SermonAudioCleanupTask {
  const { storagePath: _storagePath, ...publicTask } = task;
  return publicTask;
}
