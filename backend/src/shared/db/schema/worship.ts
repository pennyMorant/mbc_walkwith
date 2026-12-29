import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  integer,
  pgTable,
  text,
  timestamp
} from "drizzle-orm/pg-core";

/** The one service the church streams every week. */
export const worshipSchedule = pgTable(
  "worship_schedule",
  {
    id: integer("id").primaryKey().default(1),
    // 0 is Sunday; the time is the church's (`church.timezone`).
    weekday: integer("weekday").notNull(),
    startTime: text("start_time").notNull(),
    durationMinutes: integer("duration_minutes").notNull(),
    channelUrl: text("channel_url"),
    isShown: boolean("is_shown").notNull().default(true),
    revision: integer("revision").notNull().default(1),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
  },
  (table) => ({
    singleRowCheck: check("worship_schedule_single_row_check", sql`${table.id} = 1`),
    weekdayCheck: check(
      "worship_schedule_weekday_check",
      sql`${table.weekday} between 0 and 6`
    )
  })
);

/** The video of one week's service. */
export const worshipServices = pgTable("worship_services", {
  // The day on the church's calendar.
  date: date("date", { mode: "string" }).primaryKey(),
  youtubeVideoId: text("youtube_video_id"),
  revision: integer("revision").notNull().default(1),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
});
