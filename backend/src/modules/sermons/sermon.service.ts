import type {
  CreateLocalSermonDraftRequest,
  LocalSermonPackageRequest,
  PublicSermon,
  SermonListQuery,
  SermonRecommendationQuery,
  Sermon,
  SermonStatus,
  UpdateSermonRequest
} from "@mbc/api-contracts";
import { publicSermonSchema } from "@mbc/api-contracts";

import { isAppError } from "../../shared/http/app-error.js";
import {
  clientRequest,
  settleClientRequest
} from "../../shared/idempotency/client_request.js";
import type { AuditLogInput } from "../audit/audit.repository.js";
import type { NotificationIntent } from "../notifications/notification_intent_copy.js";
import { sermonPublishedIntent } from "../notifications/notification_intents.js";
import {
  publishedSermonAssetLocked,
  sermonDraftRequestConflict,
  sermonStateChanged,
  uploadFailedInStorage
} from "./sermon-errors.js";
import {
  assertSermonMutationAllowed,
  validateSermonMutation
} from "./sermon_publish_policy.js";
import type { SermonMutationContext } from "./sermon_publish_policy.js";
import type { SermonRepository } from "./sermon.repository.js";
import type { SermonAudioStorageService } from "./sermon-audio-storage.service.js";
import type { SermonAudioCleanupService } from "./sermon_audio_cleanup.service.js";
import {
  publishesSermon,
  sermonChangeAudit,
  sermonDeleteAudit,
  sermonDraftAudit,
  sermonPublishAudit,
  sermonStatusAction,
  sermonUpdateAudit,
  type SermonStatusChange
} from "./sermon_audit.js";

export type { SermonMutationContext } from "./sermon_publish_policy.js";

/**
 * Sermon changes are audited here, in the change's transaction: the
 * repository records the row this service builds (sermon_audit.ts), so a
 * failed audit undoes the change and the request can be retried with the
 * same revision. A change that publishes the sermon queues its notification
 * in the same transaction (the notification outbox); it is sent after the
 * commit, and object storage stays outside the transaction.
 */
export class SermonService {
  constructor(
    private readonly repository: SermonRepository,
    private readonly audioStorageService: SermonAudioStorageService,
    private readonly audioCleanupService: SermonAudioCleanupService
  ) {}

  list(query: SermonListQuery) {
    return this.repository.list(query);
  }

  searchSummaries(query: string, limit: number) {
    return this.repository.searchSummaries(query, limit);
  }

  listRecentlyUpdatedSummaries(limit: number) {
    return this.repository.listRecentlyUpdatedSummaries(limit);
  }

  countByStatus(status: SermonStatus) {
    return this.repository.countByStatus(status);
  }

  async listPublished(query: SermonListQuery) {
    const result = await this.repository.list({
      ...query,
      status: "published"
    });
    return {
      sermons: result.sermons.map(toPublicSermon),
      nextCursor: result.nextCursor
    };
  }

  recommendations(query: SermonRecommendationQuery) {
    return this.repository.recommendations(query);
  }

  discoveryFacets() {
    return this.repository.discoveryFacets();
  }

  async publishedRecommendations(query: SermonRecommendationQuery) {
    const sermons = await this.repository.recommendations(query);
    return sermons.map(toPublicSermon);
  }

  getById(id: string) {
    return this.repository.getById(id);
  }

  async getPublishedById(id: string): Promise<PublicSermon | null> {
    const sermon = await this.repository.getById(id);
    return sermon?.status === "published" ? toPublicSermon(sermon) : null;
  }

  /**
   * An admin's new draft. Its clientRequestId makes it idempotent: the
   * same draft again (a retry after a lost answer, a second click) returns
   * the sermon the first one created, as it is now, without writing or
   * auditing; the same id with another draft is refused with
   * idempotency_conflict.
   */
  async createDraft(
    input: CreateLocalSermonDraftRequest,
    actorUserId: string | null
  ) {
    const { clientRequestId, ...draft } = input;
    const submission = clientRequest(clientRequestId, {
      sourceLocale: draft.sourceLocale,
      title: draft.title,
      speaker: draft.speaker,
      sermonDate: draft.sermonDate,
      series: draft.series ?? null,
      topics: draft.topics ?? [],
      primaryReference: draft.primaryReference ?? null,
      summary: draft.summary ?? null,
      transcript: draft.transcript ?? null,
      reviewMarkdown: draft.reviewMarkdown ?? null
    });
    const result = await this.repository.createDraft(
      draft,
      submission,
      (sermon) => sermonDraftAudit(actorUserId, sermon)
    );
    return settleClientRequest(result, submission, (earlier) =>
      sermonDraftRequestConflict(earlier.id)
    );
  }

  // An edit that publishes is audited as sermon.publish and queues the
  // publish notification.
  update(
    id: string,
    input: UpdateSermonRequest,
    context: SermonMutationContext
  ) {
    return this.change(
      id,
      input,
      context,
      (before, after) => sermonUpdateAudit(context.actorUserId, before, after),
      publishNotification
    );
  }

  changeStatus(
    id: string,
    status: SermonStatusChange,
    context: SermonMutationContext
  ) {
    return this.change(id, { status }, context, (before, after) =>
      sermonChangeAudit(
        sermonStatusAction(status),
        context.actorUserId,
        before,
        after
      )
    );
  }

  // Applies input to the sermon at the context's revision. The repository
  // applies it only while the sermon still has that revision, so existing
  // is the audit row's before and decides the notification.
  private async change(
    id: string,
    input: UpdateSermonRequest,
    context: SermonMutationContext,
    audit: (before: Sermon, after: Sermon) => AuditLogInput,
    notify?: (before: Sermon, after: Sermon) => NotificationIntent | null
  ) {
    const existing = await this.repository.getById(id);
    if (!existing) {
      return null;
    }
    assertExpectedRevision(existing, context.expectedRevision);
    validateSermonMutation(existing, input, context);
    const updated = await this.repository.update(
      id,
      input,
      { expectedRevision: context.expectedRevision },
      (after) => audit(existing, after),
      notify && ((after) => notify(existing, after))
    );
    if (updated) {
      return updated;
    }
    const current = await this.repository.getById(id);
    if (!current) {
      return null;
    }
    validateSermonMutation(current, input, context);
    throw sermonStateChanged(id);
  }

  publish(id: string, context: SermonMutationContext) {
    return this.change(
      id,
      { status: "published" },
      context,
      (before, after) => sermonPublishAudit(context.actorUserId, before, after),
      publishNotification
    );
  }

  importLocalPackage(
    id: string,
    input: LocalSermonPackageRequest,
    context: SermonMutationContext
  ) {
    return this.change(
      id,
      {
        ...(input.title ? { title: input.title } : {}),
        ...(input.speaker ? { speaker: input.speaker } : {}),
        ...(input.sermonDate ? { sermonDate: input.sermonDate } : {}),
        ...(input.series !== undefined ? { series: input.series } : {}),
        ...(input.topics !== undefined ? { topics: input.topics } : {}),
        ...(input.primaryReference !== undefined
          ? { primaryReference: input.primaryReference }
          : {}),
        ...(input.summary !== undefined ? { summary: input.summary } : {}),
        ...(input.durationSeconds !== undefined
          ? { durationSeconds: input.durationSeconds }
          : {}),
        transcript: input.transcript,
        outline: input.outline,
        references: input.references,
        ...(input.reviewMarkdown !== undefined
          ? { reviewMarkdown: input.reviewMarkdown }
          : {}),
        processingMetadata: input.processingMetadata,
        ...(input.submitForReview ? { status: "needs_review" as const } : {})
      },
      context,
      (before, after) =>
        sermonChangeAudit(
          "sermon.import_local_package",
          context.actorUserId,
          before,
          after
        )
    );
  }

  async attachAudio(
    id: string,
    input: { buffer: Buffer; fileName: string; mimeType: string },
    context: SermonMutationContext
  ) {
    const existing = await this.repository.getById(id);
    if (!existing) {
      return null;
    }
    assertExpectedRevision(existing, context.expectedRevision);
    assertSermonMutationAllowed(existing, existing.status, context);
    const existingAudio = await this.repository.getAudioRecord(id);
    const stored = await this.storeUnboundAudio(id, input);
    // When the binding or its audit fails, cleaning the new object up now
    // deletes it. The cleanup keeps an object whose binding committed.
    const updated = await this.repository
      .attachAudio(
        id,
        stored,
        {
          expectedRevision: context.expectedRevision,
          audioCleanupCandidateStoragePath: stored.storagePath,
          ...(existingAudio?.storagePath &&
          existingAudio.storagePath !== stored.storagePath
            ? {
                audioCleanup: {
                  storagePath: existingAudio.storagePath,
                  reason: "audio_replaced" as const
                }
              }
            : {})
        },
        (after) =>
          sermonChangeAudit(
            "sermon.upload_audio",
            context.actorUserId,
            existing,
            after
          )
      )
      .catch(async (error: unknown) => {
        await this.audioCleanupService.discardUnbound(id, stored.storagePath);
        throw error;
      });
    if (!updated) {
      await this.audioCleanupService.discardUnbound(id, stored.storagePath);
      if (await this.repository.getById(id)) {
        throw sermonStateChanged(id);
      }
      return null;
    }
    if (
      existingAudio?.storagePath &&
      existingAudio.storagePath !== stored.storagePath
    ) {
      await this.audioCleanupService.processBestEffort(
        existingAudio.storagePath,
        "audio_replaced"
      );
    }
    return updated;
  }

  // The upload's cleanup candidate is there before its object, so an object
  // that is never bound is always deleted.
  private async storeUnboundAudio(
    id: string,
    input: { buffer: Buffer; fileName: string; mimeType: string }
  ) {
    try {
      const planned = this.audioStorageService.planAudio({
        sermonId: id,
        ...input
      });
      await this.audioCleanupService.schedule({
        sermonId: id,
        storagePath: planned.storagePath,
        reason: "unbound_upload"
      });
      await this.audioStorageService
        .saveAudio(id, planned, input.buffer)
        .catch(async (error: unknown) => {
          await this.audioCleanupService.discardUnbound(id, planned.storagePath);
          throw error;
        });
      return planned;
    } catch (error) {
      if (isAppError(error) && error.code === "object_upload_failed") {
        throw uploadFailedInStorage(id, error);
      }
      throw error;
    }
  }

  async removeAudio(
    id: string,
    context: SermonMutationContext
  ) {
    const existing = await this.repository.getById(id);
    if (!existing) {
      return null;
    }
    assertExpectedRevision(existing, context.expectedRevision);
    assertSermonMutationAllowed(existing, existing.status, context);
    if (existing.status === "published") {
      throw publishedSermonAssetLocked(id, "audio");
    }
    const existingAudio = await this.repository.getAudioRecord(id);
    const updated = await this.repository.removeAudio(
      id,
      {
        expectedRevision: context.expectedRevision,
        ...(existingAudio?.storagePath
          ? {
              audioCleanup: {
                storagePath: existingAudio.storagePath,
                reason: "audio_removed" as const
              }
            }
          : {})
      },
      (after) =>
        sermonChangeAudit(
          "sermon.remove_audio",
          context.actorUserId,
          existing,
          after
        )
    );
    if (!updated) {
      if (await this.repository.getById(id)) {
        throw sermonStateChanged(id);
      }
      return null;
    }
    if (existingAudio?.storagePath) {
      await this.audioCleanupService.processBestEffort(
        existingAudio.storagePath,
        "audio_removed"
      );
    }
    return updated;
  }

  async readAudio(id: string, rangeHeader: string | undefined) {
    const audio = await this.repository.getAudioRecord(id);
    if (!audio?.storagePath) {
      return null;
    }
    try {
      return await this.audioStorageService.readAudio({
        storagePath: audio.storagePath,
        mimeType: audio.mimeType,
        rangeHeader
      });
    } catch (error) {
      // Only a missing object is `media_missing`; a store that cannot
      // answer (`object_read_failed`, 503) stays retryable.
      if (isAppError(error) && error.code === "object_not_found") {
        return null;
      }
      throw error;
    }
  }

  archive(id: string, context: SermonMutationContext) {
    return this.change(id, { status: "archived" }, context, (before, after) =>
      sermonChangeAudit("sermon.archive", context.actorUserId, before, after)
    );
  }

  async delete(
    id: string,
    context: SermonMutationContext
  ) {
    const existing = await this.repository.getById(id);
    if (!existing) {
      return false;
    }
    assertExpectedRevision(existing, context.expectedRevision);
    assertSermonMutationAllowed(existing, existing.status, context);
    const existingAudio = await this.repository.getAudioRecord(id);
    const deleted = await this.repository.delete(
      id,
      {
        expectedRevision: context.expectedRevision,
        ...(existingAudio?.storagePath
          ? {
              audioCleanup: {
                storagePath: existingAudio.storagePath,
                reason: "sermon_deleted" as const
              }
            }
          : {})
      },
      (sermon) => sermonDeleteAudit(context.actorUserId, sermon)
    );
    if (!deleted && (await this.repository.getById(id))) {
      throw sermonStateChanged(id);
    }
    if (deleted && existingAudio?.storagePath) {
      await this.audioCleanupService.processBestEffort(
        existingAudio.storagePath,
        "sermon_deleted"
      );
    }
    return deleted;
  }
}

// The new sermon notification, queued by the change that publishes the
// sermon; publishing it again queues nothing.
function publishNotification(before: Sermon, after: Sermon) {
  return publishesSermon(before.status, after)
    ? sermonPublishedIntent(after)
    : null;
}

function toPublicSermon(sermon: Sermon): PublicSermon {
  return publicSermonSchema.parse(sermon);
}

function assertExpectedRevision(sermon: Sermon, expectedRevision: number) {
  if (sermon.revision !== expectedRevision) {
    throw sermonStateChanged(sermon.id);
  }
}
