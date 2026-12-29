import type {
  PublicWorship,
  WorshipOverview,
  WorshipSchedule,
  WorshipScheduleSaveRequest,
  WorshipService as WeeklyService,
  WorshipServiceSaveRequest
} from "@mbc/api-contracts";
import { youtubeVideoId } from "@mbc/api-contracts";

import { dateInZone } from "../../shared/time/zoned_time.js";
import { readChurchTimeZone } from "../settings/church_time_zone.js";
import type { SettingsRepository } from "../settings/settings.repository.js";
import type { WorshipAudit, WorshipRepository } from "./worship.repository.js";
import { isOver, serviceDates, serviceOn } from "./worship_calendar.js";
import {
  worshipServiceNotScheduled,
  worshipStateChanged,
  worshipVideoAlreadyUsed
} from "./worship_errors.js";

/** How many coming services co-workers can prepare. */
const comingServices = 5;
/** How long before a service a missing video becomes work to do. */
const videoDueBefore = 3 * 24 * 60 * 60_000;

/**
 * The service the church streams every week. Its day and time are set once;
 * a week holds only its own video.
 */
export class WorshipService {
  constructor(
    private readonly repository: WorshipRepository,
    private readonly settings: Pick<SettingsRepository, "getByKey">
  ) {}

  async overview(): Promise<WorshipOverview> {
    const [schedule, timeZone] = await this.scheduleAndZone();
    return {
      timeZone,
      schedule,
      services: schedule
        ? await this.editableServices(schedule, timeZone, new Date())
        : []
    };
  }

  /**
   * On another weekday the coming services are other days, so the videos of
   * those are taken out.
   */
  async saveSchedule(
    { expectedRevision, ...content }: WorshipScheduleSaveRequest,
    actorUserId: string | null
  ): Promise<WorshipOverview> {
    const [before, timeZone] = await this.scheduleAndZone();
    const now = new Date();
    const clearFrom =
      before && before.weekday !== content.weekday
        ? (await this.servicesAround(before, timeZone, now)).find(
            (service) => !isOver(service, now)
          )!.date
        : null;
    const saved = await this.repository.saveSchedule(
      content,
      expectedRevision,
      clearFrom,
      audited("worship_schedule", actorUserId, () => "weekly")
    );
    if (!saved) throw worshipStateChanged("schedule");
    return this.overview();
  }

  async saveVideo(
    date: string,
    { expectedRevision, videoUrl }: WorshipServiceSaveRequest,
    actorUserId: string | null
  ): Promise<WorshipOverview> {
    const { services } = await this.overview();
    if (!services.some((service) => service.date === date))
      throw worshipServiceNotScheduled(date);
    const videoId = videoUrl && youtubeVideoId(videoUrl);
    if (videoId) {
      const used = await this.repository.findByVideo(videoId);
      if (used && used.date !== date) throw worshipVideoAlreadyUsed(used.date);
    }
    const saved = await this.repository.saveVideo(
      date,
      videoId,
      expectedRevision,
      audited("worship_service", actorUserId, (after) => after.date)
    );
    if (!saved) throw worshipStateChanged(date);
    return this.overview();
  }

  /** Whether visitors will soon look, or look now, for a stream without a video. */
  async missesVideo(now = new Date()): Promise<boolean> {
    const [schedule, timeZone] = await this.scheduleAndZone();
    if (!schedule?.isShown) return false;
    const next = (await this.servicesAround(schedule, timeZone, now)).find(
      (service) => !isOver(service, now)
    )!;
    return (
      next.youtubeVideoId === null &&
      Date.parse(next.startsAt) - now.getTime() <= videoDueBefore
    );
  }

  /** What the website and the App show; null while the church shows no services. */
  async forVisitors(): Promise<PublicWorship | null> {
    const [schedule, timeZone] = await this.scheduleAndZone();
    if (!schedule?.isShown) return null;
    const now = new Date();
    const next = (await this.servicesAround(schedule, timeZone, now)).find(
      (service) => !isOver(service, now)
    )!;
    // Today's may still be going on, and so may last night's.
    const watchable = await this.repository.listWatchable(
      dateInZone(now, timeZone),
      3
    );
    const latest = watchable
      .map((record) => serviceOn(record.date, schedule, timeZone, record))
      .find((service) => isOver(service, now));
    return {
      channelUrl: schedule.channelUrl,
      next: shown(next),
      latest: latest ? shown(latest) : null
    };
  }

  /** The latest service that is over, so its video can still be put right, and the coming ones. */
  private async editableServices(
    schedule: WorshipSchedule,
    timeZone: string,
    now: Date
  ) {
    const services = await this.servicesAround(schedule, timeZone, now);
    const next = services.findIndex((service) => !isOver(service, now));
    return services.slice(next - 1, next + comingServices);
  }

  private async servicesAround(
    schedule: WorshipSchedule,
    timeZone: string,
    now: Date
  ): Promise<WeeklyService[]> {
    const dates = serviceDates(schedule, now, timeZone);
    const records = new Map(
      (await this.repository.findServices(dates)).map((record) => [
        record.date,
        record
      ])
    );
    return dates.map((date) =>
      serviceOn(date, schedule, timeZone, records.get(date))
    );
  }

  private scheduleAndZone() {
    return Promise.all([
      this.repository.getSchedule(),
      readChurchTimeZone(this.settings)
    ]);
  }
}

function shown({ startsAt, endsAt, youtubeVideoId: id }: WeeklyService) {
  return { startsAt, endsAt, youtubeVideoId: id };
}

function audited<T extends object>(
  resourceType: "worship_schedule" | "worship_service",
  actorUserId: string | null,
  resourceId: (after: T) => string
): WorshipAudit<T> {
  return (before, after) => ({
    actorUserId,
    action: `${resourceType}.save`,
    resourceType,
    resourceId: resourceId(after),
    beforeJson: before,
    afterJson: after
  });
}
