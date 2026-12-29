import type {
  CreateLocalSermonDraftRequest,
  SermonDiscoveryFacets,
  SermonAudioCleanupReason,
  Sermon,
  SermonListQuery,
  SermonRecommendationQuery,
  SermonStatus,
  UpdateSermonRequest
} from "@mbc/api-contracts";

import type {
  ClientRequest,
  ClientRequestResult
} from "../../shared/idempotency/client_request.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import type { NotificationIntentBuilder } from "../notifications/notification_outbox.js";

/** A new draft's details, without the submission that asks for it. */
export type SermonDraftInput = Omit<
  CreateLocalSermonDraftRequest,
  "clientRequestId"
>;

export type SermonListResult = {
  sermons: Sermon[];
  nextCursor: string | null;
};

export type SermonSummary = Pick<
  Sermon,
  "id" | "title" | "speaker" | "status" | "sourceLocale" | "updatedAt"
>;

export type SermonAudioInput = {
  storagePath: string;
  url: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  /** Left out or 0: the file does not say. */
  durationSeconds?: number;
  uploadedAt: Date;
};

export type SermonAudioRecord = SermonAudioInput & {
  status: "missing" | "ready" | "failed";
};

export type SermonUpdateOptions = {
  expectedRevision?: number;
  audioCleanupCandidateStoragePath?: string;
  audioCleanup?: {
    storagePath: string;
    reason: SermonAudioCleanupReason;
  };
};

export interface SermonRepository {
  list(query: SermonListQuery): Promise<SermonListResult>;
  searchSummaries(query: string, limit: number): Promise<SermonSummary[]>;
  listRecentlyUpdatedSummaries(limit: number): Promise<SermonSummary[]>;
  countByStatus(status: SermonStatus): Promise<number>;
  recommendations(query: SermonRecommendationQuery): Promise<Sermon[]>;
  discoveryFacets(): Promise<SermonDiscoveryFacets>;
  getById(id: string): Promise<Sermon | null>;
  /** The sermons whose cover this picture is. */
  listByCoverMediaId(mediaId: string): Promise<SermonSummary[]>;
  // Each change records the row audit builds from its result in the
  // change's transaction: the change and its audit commit or roll back
  // together. An update also queues the notification notify builds from its
  // result in that transaction (the notification outbox).
  /**
   * Creates the draft unless the admin submission clientRequest names
   * already created one: then, under a lock on the submission id, it
   * returns that sermon as it is now with the submission's hash, writing
   * nothing.
   */
  createDraft(
    input: SermonDraftInput,
    clientRequest: ClientRequest,
    audit: AuditLogBuilder<Sermon>
  ): Promise<ClientRequestResult<Sermon>>;
  update(
    id: string,
    input: UpdateSermonRequest,
    options: SermonUpdateOptions,
    audit: AuditLogBuilder<Sermon>,
    notify?: NotificationIntentBuilder<Sermon>
  ): Promise<Sermon | null>;
  attachAudio(
    id: string,
    input: SermonAudioInput,
    options: SermonUpdateOptions,
    audit: AuditLogBuilder<Sermon>
  ): Promise<Sermon | null>;
  removeAudio(
    id: string,
    options: SermonUpdateOptions,
    audit: AuditLogBuilder<Sermon>
  ): Promise<Sermon | null>;
  getAudioRecord(id: string): Promise<SermonAudioRecord | null>;
  // audit gets the sermon as it was deleted.
  delete(
    id: string,
    options: SermonUpdateOptions,
    audit: AuditLogBuilder<Sermon>
  ): Promise<boolean>;
}
