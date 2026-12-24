import {
  sermonStatusSchema,
  type Sermon,
  type SermonAudioCleanupStatus,
  type SermonAudioCleanupTask
} from "@mbc/api-contracts";

import { codeLabel } from "@/core/i18n/code_labels";
import type { AdminStatusTone } from "@/core/ui/AdminStatusBadge.vue";

import type { SermonPipelineStepState } from "./sermon_pipeline";

type Translate = (key: string) => string;

export type SermonLabelGroup =
  | "status"
  | "audio"
  | "cleanupStatus"
  | "cleanupReason"
  | "transcriptSource";

/**
 * The name for a code the sermon API returns (`sermonLabel.*` in
 * `core/i18n/sermon_messages.ts`). A transcript source is free text (an
 * imported file's name), so a source without a name shows as written.
 */
export function sermonLabel(t: Translate, group: SermonLabelGroup, value: string) {
  return codeLabel(t, `sermonLabel.${group}`, value);
}

/** The library's status filter: "All" first, then every sermon status by name. */
export function sermonStatusFilterItems(t: Translate) {
  return [
    { title: t("common.all"), value: "" },
    ...sermonStatusSchema.options.map((status) => ({
      title: sermonLabel(t, "status", status),
      value: status
    }))
  ];
}

/** The library's topic filter: "All topics" first, then each topic in use. */
export function sermonTopicFilterItems(t: Translate, topics: readonly string[]) {
  return [
    { title: t("sermonPage.allTopics"), value: "" },
    ...topics.map((topic) => ({ title: topic, value: topic }))
  ];
}

/** The audio cleanup filter: failed first, as the card opens on it. */
export function sermonCleanupStatusFilterItems(t: Translate) {
  const order: SermonAudioCleanupStatus[] = ["failed", "pending", "succeeded"];
  return [
    { title: t("common.all"), value: "" },
    ...order.map((status) => ({
      title: sermonLabel(t, "cleanupStatus", status),
      value: status
    }))
  ];
}

/**
 * The sermon a cleanup task belongs to, by title. The task carries only the
 * sermon id; titles come from the latest sermons the admin can read, so a
 * sermon outside them, or one that was deleted, is described instead of
 * showing its id.
 */
export function sermonCleanupSermonName(
  task: Pick<SermonAudioCleanupTask, "sermonId" | "reason">,
  titles: ReadonlyMap<string, string>,
  t: Translate
) {
  const title = titles.get(task.sermonId);
  if (title) return title;
  return task.reason === "sermon_deleted"
    ? t("sermonPage.cleanup.deletedSermon")
    : t("sermonPage.cleanup.olderSermon");
}

const audioFormats: Record<string, string> = {
  "audio/mpeg": "MP3",
  "audio/mp3": "MP3",
  "audio/mp4": "M4A",
  "audio/x-m4a": "M4A",
  "audio/aac": "AAC",
  "audio/wav": "WAV",
  "audio/x-wav": "WAV"
};

/** An uploaded file's format as admins know it (MP3, M4A, WAV). */
export function sermonAudioFormat(mimeType: string | null | undefined) {
  if (!mimeType) return null;
  return audioFormats[mimeType.toLowerCase()] ?? mimeType;
}

/** "Audio: Not uploaded", for the phone record. */
export function sermonAudioLine(t: Translate, status: string) {
  return t("sermonPage.library.audioLine").replace(
    "{status}",
    sermonLabel(t, "audio", status)
  );
}

/** "Transcript source: Typed in by hand", or nothing when no source is set. */
export function sermonTranscriptSourceLine(t: Translate, source: string) {
  const clean = source.trim();
  if (!clean) return "";
  return t("sermonPage.transcriptSource").replace(
    "{source}",
    sermonLabel(t, "transcriptSource", clean)
  );
}

/** A sermon's status badge: published reads as done, review as waiting. */
export function sermonStatusTone(status: Sermon["status"]): AdminStatusTone {
  return (
    {
      draft: "neutral",
      processing: "info",
      needs_review: "warning",
      published: "success",
      archived: "neutral",
      failed: "danger"
    } satisfies Record<Sermon["status"], AdminStatusTone>
  )[status];
}

/** Uploaded audio reads as done; a failed upload as a problem. */
export function sermonAudioStatusTone(status: Sermon["audio"]["status"]): AdminStatusTone {
  if (status === "ready") return "success";
  if (status === "failed") return "danger";
  return "neutral";
}

/** An audio cleanup task's status badge. */
export function sermonCleanupStatusTone(status: SermonAudioCleanupStatus): AdminStatusTone {
  if (status === "succeeded") return "success";
  if (status === "failed") return "danger";
  return "warning";
}

/** A pipeline step's state badge. */
export function sermonPipelineStepTone(state: SermonPipelineStepState): AdminStatusTone {
  if (state === "ready") return "success";
  if (state === "failed") return "danger";
  if (state === "queued") return "info";
  return "neutral";
}

/** The review tab's readiness badge. */
export function sermonReadinessTone(ready: boolean): AdminStatusTone {
  return ready ? "success" : "warning";
}

/**
 * The review tab's totals: each figure names what it counts
 * ("Transcript · characters").
 */
export function sermonReviewTotals(
  t: Translate,
  counts: { transcriptCharacters: number; outlineCount: number; referenceCount: number },
  locale: string
) {
  const format = new Intl.NumberFormat(locale);
  return [
    {
      id: "transcript",
      label: `${t("Transcript")} · ${t("sermons.reviewMetric.characters")}`,
      value: format.format(counts.transcriptCharacters)
    },
    {
      id: "outline",
      label: `${t("Outline")} · ${t("sermons.reviewMetric.sections")}`,
      value: format.format(counts.outlineCount)
    },
    {
      id: "references",
      label: `${t("Scripture")} · ${t("sermons.reviewMetric.references")}`,
      value: format.format(counts.referenceCount)
    }
  ];
}
