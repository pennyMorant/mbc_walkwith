import type { FastifyBaseLogger } from "fastify";

import type { NotificationService } from "./notification.service.js";

/**
 * Sends the notification a committed change queued in its transaction (see
 * notification_outbox.ts), now rather than at the retry scheduler's next
 * run. A failure is logged and does not fail the request: the change and its
 * queued tasks are committed, and the scheduler sends what this send did
 * not. The tasks' dedupe keys keep a repeated send from sending twice.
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
      { ...context, err: error },
      "queued notification send failed after commit; the retry scheduler sends it"
    );
  }
}
