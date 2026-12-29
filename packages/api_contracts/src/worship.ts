import { z } from "zod";

import { isYoutubeChannelLink, youtubeVideoId } from "./youtube.js";

/** A day on the church's calendar, such as `2026-12-27`. */
export const calendarDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((date) => {
    const day = new Date(`${date}T00:00:00Z`);
    return !Number.isNaN(day.getTime()) && day.toISOString().startsWith(date);
  }, "The day is not on the calendar.");

/** A time of day where the church is, such as `10:30`. */
export const timeOfDaySchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

/** 0 for what was never saved. */
export const worshipRevisionSchema = z
  .number()
  .int()
  .nonnegative()
  .max(2_147_483_647);

const scheduleFields = {
  /** 0 is Sunday. */
  weekday: z.number().int().min(0).max(6),
  startTime: timeOfDaySchema,
  durationMinutes: z.number().int().min(15).max(480),
  /** Where visitors go when a service has no video. */
  channelUrl: z
    .string()
    .trim()
    .max(500)
    .refine(isYoutubeChannelLink, {
      message: "The link opens no YouTube channel."
    })
    .nullable()
    .default(null),
  /** Whether the website and the App show the services. */
  isShown: z.boolean().default(true)
};

export const worshipScheduleSaveRequestSchema = z.object({
  expectedRevision: worshipRevisionSchema,
  ...scheduleFields
});

/** The service the church streams every week. */
export const worshipScheduleSchema = z.object({
  ...scheduleFields,
  revision: worshipRevisionSchema,
  updatedAt: z.string().datetime()
});

/** The video of one week's service; null takes it out. */
export const worshipServiceSaveRequestSchema = z.object({
  expectedRevision: worshipRevisionSchema,
  videoUrl: z
    .string()
    .trim()
    .max(500)
    .refine((link) => youtubeVideoId(link) !== null, {
      message: "The link opens no YouTube video."
    })
    .nullable()
});

/** One week's service, also without a video yet (revision 0). */
export const worshipServiceSchema = z.object({
  date: calendarDateSchema,
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  youtubeVideoId: z.string().nullable(),
  revision: worshipRevisionSchema
});

/** What co-workers edit (`/v1/admin/worship`). */
export const worshipOverviewSchema = z.object({
  timeZone: z.string(),
  /** Null until the weekly service is set. */
  schedule: worshipScheduleSchema.nullable(),
  /** The latest one that is over and the coming weeks, earliest first. */
  services: z.array(worshipServiceSchema)
});

export const publicWorshipServiceSchema = z.object({
  startsAt: z.string().datetime(),
  endsAt: z.string().datetime(),
  youtubeVideoId: z.string().nullable()
});

/** The weekly service on the website and in the App (`/v1/public/worship`). */
export const publicWorshipSchema = z.object({
  channelUrl: z.string().nullable(),
  /** The service going on, or else the next one. */
  next: publicWorshipServiceSchema,
  /** The latest one that is over and can be watched. */
  latest: publicWorshipServiceSchema.nullable()
});

export const publicWorshipResponseSchema = z.object({
  /** Null while the church shows no services. */
  worship: publicWorshipSchema.nullable()
});

export type WorshipSchedule = z.infer<typeof worshipScheduleSchema>;
export type WorshipScheduleSaveRequest = z.infer<
  typeof worshipScheduleSaveRequestSchema
>;
export type WorshipService = z.infer<typeof worshipServiceSchema>;
export type WorshipServiceSaveRequest = z.infer<
  typeof worshipServiceSaveRequestSchema
>;
export type WorshipOverview = z.infer<typeof worshipOverviewSchema>;
export type PublicWorship = z.infer<typeof publicWorshipSchema>;
export type PublicWorshipService = z.infer<typeof publicWorshipServiceSchema>;
export type PublicWorshipResponse = z.infer<typeof publicWorshipResponseSchema>;
