import type {
  Sermon,
  SermonListQuery,
  SermonRecommendationQuery,
  UpdateSermonRequest
} from "@mbc/api-contracts";
import type {
  ClientRequest,
  ClientRequestResult
} from "../../shared/idempotency/client_request.js";
import { InMemoryClientRequests } from "../../shared/idempotency/in_memory_client_requests.js";
import type {
  AuditLogBuilder,
  AuditLogWriter
} from "../audit/audit.repository.js";
import {
  rememberEntries,
  withDeferredAudit
} from "../audit/deferred_audit_writer.js";
import type {
  SermonAudioInput,
  SermonAudioRecord,
  SermonDraftInput,
  SermonListResult,
  SermonRepository,
  SermonSummary,
  SermonUpdateOptions
} from "./sermon.repository.js";
import { InMemorySermonAudioCleanupRepository } from "./in_memory_sermon_audio_cleanup.repository.js";
import { newInMemorySermonDraft } from "./in_memory_sermon_draft.js";
import { emptyAudio, seedSermons } from "./in_memory_sermon_seed.js";
import { recommendationScore } from "./sermon_recommendation_ranker.js";

/**
 * The in-memory sermon and audio cleanup repositories, sharing one task
 * store: a sermon change whose audit fails puts back the cleanup tasks it
 * scheduled or discarded, as its Postgres transaction does.
 */
export function inMemorySermonRepositories(audit: AuditLogWriter) {
  const sermonAudioCleanupRepository =
    new InMemorySermonAudioCleanupRepository(audit);
  return {
    sermonRepository: new InMemorySermonRepository(
      audit,
      sermonAudioCleanupRepository
    ),
    sermonAudioCleanupRepository
  };
}

export class InMemorySermonRepository implements SermonRepository {
  private sermons = new Map<string, Sermon>(
    seedSermons.map((sermon) => [sermon.id, sermon])
  );
  private audioRecords = new Map<string, SermonAudioRecord>();
  // The unique index on sermons.client_request_id.
  private draftRequests = new InMemoryClientRequests();

  constructor(
    private readonly audit: AuditLogWriter,
    private readonly audioCleanupRepository?: InMemorySermonAudioCleanupRepository
  ) {}

  async list(query: SermonListQuery): Promise<SermonListResult> {
    const normalizedQuery = query.query?.trim().toLowerCase();
    const filteredRows = [...this.sermons.values()]
      .filter((sermon) => {
        if (query.status && sermon.status !== query.status) {
          return false;
        }
        if (query.speaker && sermon.speaker !== query.speaker) {
          return false;
        }
        if (query.series && sermon.series !== query.series) {
          return false;
        }
        if (query.topic && !sermon.topics.includes(query.topic)) {
          return false;
        }
        if (!sermonInRange(sermon, query.from, query.to)) {
          return false;
        }
        if (
          query.bookId &&
          !sermon.references.some((reference) =>
            reference.verseId.startsWith(`${query.bookId}.`)
          )
        ) {
          return false;
        }
        if (normalizedQuery) {
          const haystack = [
            sermon.title,
            sermon.speaker,
            sermon.series,
            ...sermon.topics,
            sermon.primaryReference,
            sermon.summary,
            sermon.transcript?.text,
            ...sermon.references.flatMap((reference) => [
              reference.reference,
              reference.note
            ])
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          return haystack.includes(normalizedQuery);
        }
        return true;
      })
      .sort((a, b) => b.sermonDate.localeCompare(a.sermonDate));
    const cursorDate = query.cursor ? new Date(query.cursor) : null;
    const rows = cursorDate
      ? filteredRows.filter((sermon) => new Date(sermon.sermonDate) < cursorDate)
      : filteredRows;
    const pageRows = rows.slice(0, query.limit + 1);

    return {
      sermons: pageRows.slice(0, query.limit),
      nextCursor:
        pageRows.length > query.limit
          ? new Date(pageRows[query.limit]!.sermonDate).toISOString()
          : null
    };
  }

  async countByStatus(status: Sermon["status"]): Promise<number> {
    return [...this.sermons.values()].filter(
      (sermon) => sermon.status === status
    ).length;
  }

  async searchSummaries(query: string, limit: number): Promise<SermonSummary[]> {
    const result = await this.list({ query, limit });
    return result.sermons.map(toSermonSummary);
  }

  async listRecentlyUpdatedSummaries(limit: number): Promise<SermonSummary[]> {
    return [...this.sermons.values()]
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, limit)
      .map(toSermonSummary);
  }

  async getById(id: string): Promise<Sermon | null> {
    return this.sermons.get(id) ?? null;
  }

  // The lookup and the insert run with no await between them, so copies
  // of one submission in flight at once create one draft.
  async createDraft(
    input: SermonDraftInput,
    clientRequest: ClientRequest,
    audit: AuditLogBuilder<Sermon>
  ): Promise<ClientRequestResult<Sermon>> {
    const earlier = this.draftRequests.earlier(
      "",
      clientRequest.id,
      this.sermons
    );
    if (earlier) {
      return earlier;
    }
    const sermon = newInMemorySermonDraft(input);
    await this.audited(sermon.id, audit, async () => {
      this.sermons.set(sermon.id, sermon);
      this.draftRequests.remember("", clientRequest, sermon.id);
      return sermon;
    });
    return { status: "created", value: sermon };
  }

  async recommendations(query: SermonRecommendationQuery): Promise<Sermon[]> {
    return [...this.sermons.values()]
      .filter((sermon) => sermon.status === "published")
      .map((sermon) => ({
        sermon,
        score: recommendationScore(sermon, query)
      }))
      .filter((row) => row.score > 0)
      .sort((a, b) => {
        const scoreCompare = b.score - a.score;
        if (scoreCompare !== 0) {
          return scoreCompare;
        }
        return b.sermon.sermonDate.localeCompare(a.sermon.sermonDate);
      })
      .slice(0, query.limit)
      .map((row) => row.sermon);
  }

  async discoveryFacets() {
    const published = [...this.sermons.values()].filter(
      (sermon) => sermon.status === "published"
    );
    return {
      speakers: sortedUnique(published.map((sermon) => sermon.speaker)),
      series: sortedUnique(
        published.flatMap((sermon) => (sermon.series ? [sermon.series] : []))
      ),
      topics: sortedUnique(published.flatMap((sermon) => sermon.topics))
    };
  }

  async update(
    id: string,
    input: UpdateSermonRequest,
    options: SermonUpdateOptions,
    audit: AuditLogBuilder<Sermon>
  ): Promise<Sermon | null> {
    return this.audited(id, audit, () => this.updateNow(id, input, options));
  }

  async attachAudio(
    id: string,
    input: SermonAudioInput,
    options: SermonUpdateOptions,
    audit: AuditLogBuilder<Sermon>
  ): Promise<Sermon | null> {
    return this.audited(id, audit, () =>
      this.attachAudioNow(id, input, options)
    );
  }

  async removeAudio(
    id: string,
    options: SermonUpdateOptions,
    audit: AuditLogBuilder<Sermon>
  ): Promise<Sermon | null> {
    return this.audited(id, audit, () => this.removeAudioNow(id, options));
  }

  async getAudioRecord(id: string): Promise<SermonAudioRecord | null> {
    return this.audioRecords.get(id) ?? null;
  }

  async delete(
    id: string,
    options: SermonUpdateOptions,
    audit: AuditLogBuilder<Sermon>
  ): Promise<boolean> {
    return (
      (await this.audited(id, audit, () => this.deleteNow(id, options))) !==
      null
    );
  }

  // Like the Postgres transaction: the change's audit row is written only
  // once the change succeeded, and a failed change or audit puts back the
  // sermon, its audio record and its audio cleanup tasks.
  private audited(
    sermonId: string,
    audit: AuditLogBuilder<Sermon>,
    change: () => Promise<Sermon | null>
  ): Promise<Sermon | null> {
    const rollbacks = [
      rememberEntries(this.sermons, (_, id) => id === sermonId),
      rememberEntries(this.audioRecords, (_, id) => id === sermonId),
      this.audioCleanupRepository?.rememberTasks(sermonId),
      this.draftRequests.snapshot()
    ];
    return withDeferredAudit(
      this.audit,
      async (writer) => {
        const sermon = await change();
        if (sermon) {
          await writer.record(audit(sermon));
        }
        return sermon;
      },
      () => rollbacks.forEach((rollback) => rollback?.())
    );
  }

  private async updateNow(
    id: string,
    input: UpdateSermonRequest,
    options: SermonUpdateOptions
  ): Promise<Sermon | null> {
    const existing = this.sermons.get(id);
    if (!existing) {
      return null;
    }
    if (
      options.expectedRevision !== undefined &&
      options.expectedRevision !== existing.revision
    ) {
      return null;
    }

    const nextStatus = input.status ?? existing.status;
    const updated: Sermon = {
      ...existing,
      revision: existing.revision + 1,
      sourceLocale: input.sourceLocale ?? existing.sourceLocale,
      title: input.title ?? existing.title,
      speaker: input.speaker ?? existing.speaker,
      sermonDate: input.sermonDate ?? existing.sermonDate,
      series: input.series === undefined ? existing.series : input.series,
      topics: input.topics ?? existing.topics,
      primaryReference:
        input.primaryReference === undefined
          ? existing.primaryReference
          : input.primaryReference,
      summary: input.summary === undefined ? existing.summary : input.summary,
      durationSeconds: input.durationSeconds ?? existing.durationSeconds,
      status: nextStatus,
      outline: input.outline ?? existing.outline,
      references: input.references ?? existing.references,
      transcript:
        input.transcript === undefined ? existing.transcript : input.transcript,
      reviewMarkdown:
        input.reviewMarkdown === undefined
          ? existing.reviewMarkdown
          : input.reviewMarkdown,
      processingMetadata:
        input.processingMetadata === undefined
          ? existing.processingMetadata
          : input.processingMetadata,
      publishedAt: nextPublishedAt(existing.publishedAt, nextStatus),
      updatedAt: new Date().toISOString()
    };
    this.sermons.set(id, updated);
    return updated;
  }

  private async attachAudioNow(
    id: string,
    input: SermonAudioInput,
    options: SermonUpdateOptions
  ): Promise<Sermon | null> {
    const existing = this.sermons.get(id);
    if (!existing || !matchesRevision(existing, options)) {
      return null;
    }
    await this.scheduleAudioCleanup(id, options);
    await this.discardAudioCleanupCandidate(options);
    const updated: Sermon = {
      ...existing,
      revision: existing.revision + 1,
      audio: {
        url: input.url,
        fileName: input.fileName,
        mimeType: input.mimeType,
        sizeBytes: input.sizeBytes,
        status: "ready",
        uploadedAt: input.uploadedAt.toISOString()
      },
      updatedAt: new Date().toISOString()
    };
    this.sermons.set(id, updated);
    this.audioRecords.set(id, {
      storagePath: input.storagePath,
      url: input.url,
      fileName: input.fileName,
      mimeType: input.mimeType,
      sizeBytes: input.sizeBytes,
      uploadedAt: input.uploadedAt,
      status: "ready"
    });
    return updated;
  }

  private async removeAudioNow(
    id: string,
    options: SermonUpdateOptions
  ): Promise<Sermon | null> {
    const existing = this.sermons.get(id);
    if (!existing || !matchesRevision(existing, options)) {
      return null;
    }
    await this.scheduleAudioCleanup(id, options);
    const updated: Sermon = {
      ...existing,
      revision: existing.revision + 1,
      audio: emptyAudio(),
      updatedAt: new Date().toISOString()
    };
    this.sermons.set(id, updated);
    this.audioRecords.delete(id);
    return updated;
  }

  // Returns the sermon it deleted.
  private async deleteNow(
    id: string,
    options: SermonUpdateOptions
  ): Promise<Sermon | null> {
    const existing = this.sermons.get(id);
    if (!existing || !matchesRevision(existing, options)) {
      return null;
    }
    await this.scheduleAudioCleanup(id, options);
    this.audioRecords.delete(id);
    this.sermons.delete(id);
    return existing;
  }

  private async scheduleAudioCleanup(
    sermonId: string,
    options: SermonUpdateOptions
  ) {
    if (!options.audioCleanup) {
      return;
    }
    if (!this.audioCleanupRepository) {
      throw new Error("Sermon audio cleanup repository is required.");
    }
    await this.audioCleanupRepository.schedule({
      sermonId,
      ...options.audioCleanup
    });
  }

  private async discardAudioCleanupCandidate(options: SermonUpdateOptions) {
    if (!options.audioCleanupCandidateStoragePath) {
      return;
    }
    if (!this.audioCleanupRepository) {
      throw new Error("Sermon audio cleanup repository is required.");
    }
    await this.audioCleanupRepository.discardByStoragePath(
      options.audioCleanupCandidateStoragePath
    );
  }
}

function toSermonSummary(sermon: Sermon): SermonSummary {
  const { id, title, speaker, status, sourceLocale, updatedAt } = sermon;
  return { id, title, speaker, status, sourceLocale, updatedAt };
}

function matchesRevision(
  sermon: Sermon,
  options: SermonUpdateOptions
): boolean {
  return (
    options.expectedRevision === undefined ||
    options.expectedRevision === sermon.revision
  );
}

function sortedUnique(values: string[]): string[] {
  return [...new Set(values)].sort((left, right) => left.localeCompare(right));
}

function nextPublishedAt(
  existingPublishedAt: string | null,
  status: Sermon["status"]
): string | null {
  if (status === "published" && existingPublishedAt === null) {
    return new Date().toISOString();
  }
  if (status !== "published") {
    return null;
  }
  return existingPublishedAt;
}

function sermonInRange(
  sermon: Sermon,
  from: string | undefined,
  to: string | undefined
) {
  if (!from && !to) {
    return true;
  }
  const sermonDate = new Date(sermon.sermonDate);
  if (Number.isNaN(sermonDate.valueOf())) {
    return false;
  }
  if (from && sermonDate < new Date(from)) {
    return false;
  }
  if (to && sermonDate >= new Date(to)) {
    return false;
  }
  return true;
}
