import type { MemberPushDevice } from "@mbc/api-contracts";

import { isAppError } from "../../shared/http/app-error.js";
import type { NotificationDeliveryTask } from "./notification-delivery.repository.js";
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

export function sendResultFromTask(task: NotificationDeliveryTask): PushSendResult {
  const result = task.providerEvidence.result;
  if (isPushSendResult(result)) {
    return result;
  }
  return {
    attempted: task.recipientCount,
    sent: task.recipientCount,
    failed: 0,
    revokedTokens: 0
  };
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

function isPushSendResult(value: unknown): value is PushSendResult {
  if (value == null || typeof value !== "object") {
    return false;
  }
  const candidate = value as Partial<PushSendResult>;
  return (
    typeof candidate.attempted === "number" &&
    typeof candidate.sent === "number" &&
    typeof candidate.failed === "number" &&
    typeof candidate.revokedTokens === "number"
  );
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
