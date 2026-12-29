import type { AuditLogInput } from "../audit/audit.repository.js";
import type { NotificationDeliveryTask } from "./notification-delivery.repository.js";
import type { PushSendResult } from "./push.provider.js";
import { publicSendResult } from "./notification_send_results.js";

/** The audit row for an admin's cancel; written in its transaction. */
export function notificationDeliveryCancelAudit(
  actorAdminUserId: string,
  task: NotificationDeliveryTask
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action: "notification.delivery.cancel",
    resourceType: "notification_delivery_task",
    resourceId: task.id,
    afterJson: {
      status: task.status,
      type: task.type,
      audience: task.audience,
      preferenceKey: task.preferenceKey,
      attempts: task.attempts
    }
  };
}

/**
 * The audit row for an admin's retry of one task: how many devices the push
 * reached. The provider is called first; the row is written in the
 * transaction that records what the attempt did to the task.
 */
export function notificationDeliveryRetryAudit(
  actorAdminUserId: string,
  taskId: string,
  result: PushSendResult
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action: "notification.delivery.retry_one",
    resourceType: "notification_delivery_task",
    resourceId: taskId,
    afterJson: publicSendResult(result)
  };
}
