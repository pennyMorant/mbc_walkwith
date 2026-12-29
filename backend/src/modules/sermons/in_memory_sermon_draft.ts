import type { Sermon } from "@mbc/api-contracts";
import { randomUUID } from "node:crypto";

import type { SermonDraftInput } from "./sermon.repository.js";
import { emptyAudio } from "./in_memory_sermon_seed.js";

/** A new in-memory draft as the Postgres repository would create it. */
export function newInMemorySermonDraft(input: SermonDraftInput): Sermon {
  const now = new Date().toISOString();
  return {
    id: `sermon_${randomUUID()}`,
    revision: 0,
    sourceLocale: input.sourceLocale,
    title: input.title,
    speaker: input.speaker,
    sermonDate: input.sermonDate,
    series: input.series ?? null,
    topics: input.topics ?? [],
    primaryReference: input.primaryReference ?? null,
    summary: input.summary ?? null,
    durationSeconds: 0,
    coverMediaId: input.coverMediaId ?? null,
    thumbnailUrl: null,
    audio: emptyAudio(),
    status: "draft",
    publishedAt: null,
    outline: [],
    references: [],
    transcript: input.transcript
      ? { ...input.transcript, updatedAt: now }
      : null,
    reviewMarkdown: input.reviewMarkdown ?? null,
    createdAt: now,
    updatedAt: now
  };
}
