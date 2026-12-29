import type { MemberPushDevice } from "@mbc/api-contracts";

import { isAppError } from "../../shared/http/app-error.js";
import type { NotificationDeliveryFailureInput } from "./notification-delivery.repository.js";
import type { PushSendResult } from "./push.provider.js";

export function mergeSendResults(results: PushSendResult[]): PushSendResult {
  return results.reduce<PushSendResult>(
    (total, result) => ({
      attempted: total.attempted + result.attempted,
      sent: total.sent + result.sent,
      failed: total.failed + result.failed,
      revokedTokens: total.revokedTokens + result.revokedTokens
    }),
    { attempted: 0, sent: 0, failed: 0, revokedTokens: 0 }
  );
}

export function skippedResult(): PushSendResult {
  return {
    attempted: 0,
    sent: 0,
    failed: 0,
    revokedTokens: 0
  };
}

export function failedResult(recipientCount: number): PushSendResult {
  return {
    attempted: recipientCount,
    sent: 0,
    failed: recipientCount,
    revokedTokens: 0
  };
}

export function publicSendResult(result: PushSendResult): PushSendResult {
  return {
    attempted: result.attempted,
    sent: result.sent,
    failed: result.failed,
    revokedTokens: result.revokedTokens
  };
}

export function retryDeviceIdsForResult(
  result: PushSendResult,
  devices: MemberPushDevice[]
) {
  if (result.failed <= 0) {
    return [];
  }
  const attemptedDeviceIds = new Set(devices.map((device) => device.id));
  const requested = result.retryDeviceIds;
  if (!requested) {
    return [...attemptedDeviceIds];
  }
  return [...new Set(requested)].filter((id) => attemptedDeviceIds.has(id));
}

/**
 * An attempt that was sent but whose outcome could not be written. Only the
 * devices the push did not reach are left. The scheduler finishes an
 * automatic attempt, unless it failed for good; an admin's, whose audit row
 * is missing too, waits for an admin.
 */
export function unrecordedDeliveryFailure(
  result: PushSendResult,
  pendingDeviceIds: string[],
  automatic: boolean
): NotificationDeliveryFailureInput {
  return {
    code: "notification_delivery_unrecorded",
    message:
      "The notification was sent but its outcome could not be recorded. Retry it to finish.",
    retryable:
      automatic && (result.failed === 0 || pendingDeviceIds.length > 0),
    evidence: { result: publicSendResult(result) },
    pendingDeviceIds
  };
}

export function deliveryFailureFromError(error: unknown) {
  if (isAppError(error)) {
    return {
      code: error.code,
      message: error.message,
      retryable: error.retryable,
      evidence: error.evidence
    };
  }
  return {
    code: "notification_delivery_failed",
    message: error instanceof Error ? error.message : "Notification failed.",
    retryable: true
  };
}
