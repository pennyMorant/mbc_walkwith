import type { WorshipSchedule } from "@mbc/api-contracts";

import type { AuditLogInput } from "../audit/audit.repository.js";

export type WorshipScheduleContent = Omit<
  WorshipSchedule,
  "revision" | "updatedAt"
>;

export type WorshipServiceRecord = {
  /** The day on the church's calendar. */
  date: string;
  youtubeVideoId: string | null;
  revision: number;
};

/** The row of a change, from what was there before it (null for a new one). */
export type WorshipAudit<T> = (before: T | null, after: T) => AuditLogInput;

/**
 * Each change is applied only at expectedRevision (0 for what was never
 * saved), with its audit row in the same transaction; otherwise it changes
 * nothing and returns null.
 */
export interface WorshipRepository {
  getSchedule(): Promise<WorshipSchedule | null>;
  /** Also takes out the videos of the days from [clearFrom] on, if given. */
  saveSchedule(
    content: WorshipScheduleContent,
    expectedRevision: number,
    clearFrom: string | null,
    audit: WorshipAudit<WorshipSchedule>
  ): Promise<WorshipSchedule | null>;
  /** The videos of these days; a day never saved is left out. */
  findServices(dates: string[]): Promise<WorshipServiceRecord[]>;
  /** The latest with a video, up to and with a day. */
  listWatchable(upTo: string, limit: number): Promise<WorshipServiceRecord[]>;
  findByVideo(youtubeVideoId: string): Promise<WorshipServiceRecord | null>;
  saveVideo(
    date: string,
    youtubeVideoId: string | null,
    expectedRevision: number,
    audit: WorshipAudit<WorshipServiceRecord>
  ): Promise<WorshipServiceRecord | null>;
}
