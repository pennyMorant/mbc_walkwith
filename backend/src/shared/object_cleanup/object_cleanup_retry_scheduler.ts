import {
  IntervalScheduler,
  type SchedulerLogger
} from "../scheduling/interval_scheduler.js";

export type ObjectCleanupRetries = {
  /** Attempts the task due longest; null when none is due. */
  retryNextDue(): Promise<{ status: string } | null>;
};

/**
 * Deletes the objects whose earlier deletion failed or never ran. Each task
 * is claimed just before its attempt, so API processes share the work.
 */
export class ObjectCleanupRetryScheduler extends IntervalScheduler {
  constructor(
    objects: string,
    cleanups: ObjectCleanupRetries,
    logger: SchedulerLogger,
    options: { intervalMs: number; batchSize: number }
  ) {
    const name = `${objects} cleanup retry scheduler`;
    super(logger, {
      name,
      intervalMs: options.intervalMs,
      run: async (signal) => {
        let succeeded = 0;
        let failed = 0;
        while (succeeded + failed < options.batchSize && !signal.aborted) {
          const task = await cleanups.retryNextDue();
          if (!task) {
            break;
          }
          if (task.status === "succeeded") {
            succeeded += 1;
          } else {
            failed += 1;
          }
        }
        if (failed > 0) {
          logger.warn({ succeeded, failed }, `${name} could not delete objects`);
        } else if (succeeded > 0) {
          logger.info({ succeeded }, `${name} deleted objects`);
        }
      }
    });
  }
}
