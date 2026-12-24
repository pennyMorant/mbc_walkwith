import type { Sermon, UpdateSermonRequest } from "@mbc/api-contracts";
import { asc, eq } from "drizzle-orm";

import type { AppDb } from "../../shared/db/client.js";
import {
  sermonOutlines,
  sermonReferences,
  sermonTopics,
  sermonTranscripts,
  type sermons
} from "../../shared/db/schema/sermons.js";

type AppTransaction = Parameters<Parameters<AppDb["transaction"]>[0]>[0];
type SermonRow = typeof sermons.$inferSelect;

export async function replaceSermonChildren(
  transaction: AppTransaction,
  sermonId: string,
  input: UpdateSermonRequest,
  updatedAt: Date
) {
  if (input.outline) {
    await transaction
      .delete(sermonOutlines)
      .where(eq(sermonOutlines.sermonId, sermonId));
    if (input.outline.length > 0) {
      await transaction.insert(sermonOutlines).values(
        input.outline.map((outline, index) => ({
          sermonId,
          title: outline.title,
          summary: outline.summary,
          startSeconds: outline.startSeconds,
          position: index
        }))
      );
    }
  }

  if (input.references) {
    await transaction
      .delete(sermonReferences)
      .where(eq(sermonReferences.sermonId, sermonId));
    if (input.references.length > 0) {
      await transaction.insert(sermonReferences).values(
        input.references.map((reference) => ({
          sermonId,
          verseId: reference.verseId,
          referenceText: reference.reference,
          note: reference.note,
          startSeconds: reference.startSeconds ?? null
        }))
      );
    }
  }

  if (input.topics) {
    await transaction
      .delete(sermonTopics)
      .where(eq(sermonTopics.sermonId, sermonId));
    if (input.topics.length > 0) {
      await transaction.insert(sermonTopics).values(
        input.topics.map((topic) => ({
          sermonId,
          topic
        }))
      );
    }
  }

  if (input.transcript !== undefined) {
    await transaction
      .delete(sermonTranscripts)
      .where(eq(sermonTranscripts.sermonId, sermonId));
    if (input.transcript !== null) {
      await transaction.insert(sermonTranscripts).values({
        sermonId,
        text: input.transcript.text,
        source: input.transcript.source,
        updatedAt
      });
    }
  }
}

/** Reads a sermon row's children and returns the whole sermon. */
export async function loadSermonAggregate(
  database: Pick<AppDb, "select">,
  row: SermonRow
): Promise<Sermon> {
  const [outlineRows, referenceRows, topicRows, transcriptRows] =
    await Promise.all([
      database
        .select()
        .from(sermonOutlines)
        .where(eq(sermonOutlines.sermonId, row.id))
        .orderBy(
          asc(sermonOutlines.position),
          asc(sermonOutlines.startSeconds),
          asc(sermonOutlines.id)
        ),
      database
        .select()
        .from(sermonReferences)
        .where(eq(sermonReferences.sermonId, row.id)),
      database
        .select()
        .from(sermonTopics)
        .where(eq(sermonTopics.sermonId, row.id))
        .orderBy(asc(sermonTopics.topic)),
      database
        .select()
        .from(sermonTranscripts)
        .where(eq(sermonTranscripts.sermonId, row.id))
        .limit(1)
    ]);
  const transcript = transcriptRows[0];

  return {
    id: row.id,
    revision: row.revision,
    sourceLocale: row.sourceLocale as Sermon["sourceLocale"],
    title: row.title,
    speaker: row.speaker,
    sermonDate: dateOnly(row.sermonDate),
    series: row.series,
    topics: topicRows.map((topic) => topic.topic),
    primaryReference: row.primaryReference,
    summary: row.summary,
    durationSeconds: row.durationSeconds,
    thumbnailUrl: row.thumbnailUrl,
    audio: {
      url: row.audioUrl,
      fileName: row.audioFileName,
      mimeType: row.audioMimeType,
      sizeBytes: row.audioSizeBytes,
      status: row.audioStatus,
      uploadedAt: row.audioUploadedAt?.toISOString() ?? null
    },
    status: row.status,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    outline: outlineRows.map((outline) => ({
      title: outline.title,
      startSeconds: outline.startSeconds,
      summary: outline.summary
    })),
    references: referenceRows.map((reference) => ({
      reference: reference.referenceText,
      verseId: reference.verseId,
      note: reference.note ?? "",
      startSeconds: reference.startSeconds
    })),
    transcript: transcript
      ? {
          text: transcript.text,
          source: transcript.source,
          updatedAt: transcript.updatedAt.toISOString()
        }
      : null,
    reviewMarkdown: row.reviewMarkdown,
    processingMetadata:
      (row.processingMetadata as Sermon["processingMetadata"] | null) ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString()
  };
}

function dateOnly(value: Date): string {
  return value.toISOString().split("T")[0] ?? value.toISOString();
}
