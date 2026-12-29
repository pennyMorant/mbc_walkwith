import type { WorshipSchedule, WorshipService } from "@mbc/api-contracts";

import {
  addDays,
  dateInZone,
  weekdayOf,
  zonedInstant
} from "../../shared/time/zoned_time.js";
import type { WorshipServiceRecord } from "./worship.repository.js";

type WeeklyTime = Pick<
  WorshipSchedule,
  "weekday" | "startTime" | "durationMinutes"
>;

/** The days of the weekly service around now: two weeks back, six ahead. */
export function serviceDates(
  { weekday }: Pick<WeeklyTime, "weekday">,
  now: Date,
  timeZone: string
) {
  const today = dateInZone(now, timeZone);
  const first = addDays(today, (weekday - weekdayOf(today) + 7) % 7);
  return Array.from({ length: 9 }, (_, week) => addDays(first, (week - 2) * 7));
}

/** One week's service with its video, if it has one. */
export function serviceOn(
  date: string,
  schedule: WeeklyTime,
  timeZone: string,
  record?: WorshipServiceRecord
): WorshipService {
  const startsAt = zonedInstant(date, schedule.startTime, timeZone);
  return {
    date,
    startsAt: startsAt.toISOString(),
    endsAt: new Date(
      startsAt.getTime() + schedule.durationMinutes * 60_000
    ).toISOString(),
    youtubeVideoId: record?.youtubeVideoId ?? null,
    revision: record?.revision ?? 0
  };
}

export function isOver(service: Pick<WorshipService, "endsAt">, now: Date) {
  return new Date(service.endsAt) <= now;
}
