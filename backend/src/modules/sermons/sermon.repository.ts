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

import type { AuditLogBuilder } from "../audit/audit.repository.js";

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
  // Each change records the row audit builds from its result in the
  // change's transaction: the change and its audit commit or roll back
  // together.
  createDraft(
    input: CreateLocalSermonDraftRequest,
    audit: AuditLogBuilder<Sermon>
  ): Promise<Sermon>;
  update(
    id: string,
    input: UpdateSermonRequest,
    options: SermonUpdateOptions,
    audit: AuditLogBuilder<Sermon>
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
