import type { FastifyBaseLogger } from "fastify";

import { loggableError } from "../../shared/db/database_error_log.js";
import type { NotificationService } from "./notification.service.js";

/**
 * Sends the notification a committed change queued in its transaction (see
 * notification_outbox.ts), now rather than at the retry scheduler's next
 * run. A failure is logged and does not fail the request: the change and its
 * queued tasks are committed, and the scheduler sends what this send did
 * not. A sender claims a task before it sends, so two do not send it at
 * once, and a repeat sends only to the devices not yet reached. Only when
 * nothing could be written after a push, not even that it failed, does the
 * task come back with all its devices once the claim ends.
 */
export async function deliverAfterCommit(
  log: Pick<FastifyBaseLogger, "info" | "warn">,
  notificationService: Pick<NotificationService, "deliverQueued">,
  dedupeKey: string,
  context: Record<string, unknown>
) {
  try {
    const result = await notificationService.deliverQueued(dedupeKey);
    log.info(
      {
        ...context,
        attempted: result.attempted,
        sent: result.sent,
        failed: result.failed,
        revokedTokens: result.revokedTokens
      },
      "queued notification sent after commit"
    );
  } catch (error) {
    log.warn(
      { ...context, err: loggableError(error) },
      "queued notification send failed after commit; the retry scheduler sends it"
    );
  }
}
