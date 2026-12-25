import {
  IntervalScheduler,
  type SchedulerLogger
} from "../../../shared/scheduling/interval_scheduler.js";
import type { MemberAuthService } from "./member-auth.service.js";

const intervalMs = 60 * 60 * 1000;

/** Deletes expired member sessions and login codes every hour. */
export class MemberAuthCleanupScheduler extends IntervalScheduler {
  constructor(
    service: Pick<MemberAuthService, "deleteExpired">,
    logger: SchedulerLogger
  ) {
    super(logger, {
      name: "member auth cleanup",
      intervalMs,
      run: () => service.deleteExpired()
    });
  }
}
