import {
  IntervalScheduler,
  type SchedulerLogger
} from "../../shared/scheduling/interval_scheduler.js";
import type { NotificationService } from "./notification.service.js";

type RetryService = Pick<NotificationService, "retryDueDeliveries">;

export type NotificationRetrySchedulerOptions = {
  intervalMs: number;
  batchSize: number;
};

export class NotificationRetryScheduler extends IntervalScheduler {
  constructor(
    service: RetryService,
    logger: SchedulerLogger,
    options: NotificationRetrySchedulerOptions
  ) {
    super(logger, {
      name: "notification retry scheduler",
      intervalMs: options.intervalMs,
      run: async () => {
        const results = await service.retryDueDeliveries(options.batchSize);
        if (results.length > 0) {
          logger.info(
            {
              processed: results.length,
              attempted: results.reduce((sum, result) => sum + result.attempted, 0),
              sent: results.reduce((sum, result) => sum + result.sent, 0),
              failed: results.reduce((sum, result) => sum + result.failed, 0)
            },
            "notification retry scheduler processed due deliveries"
          );
        }
      }
    });
  }
}
