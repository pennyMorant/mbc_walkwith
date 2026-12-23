import type {
  NotificationType,
  PushRecipientAccount
} from "@mbc/api-contracts";

import type { PushDeliveryTarget } from "./push.repository.js";

export type PushMessage = {
  type: NotificationType;
  title: string;
  body: string;
  route?: string;
  data?: Record<string, string>;
};

export type PushSendResult = {
  attempted: number;
  sent: number;
  failed: number;
  revokedTokens: number;
  retryDeviceIds?: string[];
};

export interface PushProvider {
  /** Sends [message] to each target's device, naming the target's account. */
  sendToDevices(
    targets: PushDeliveryTarget[],
    message: PushMessage
  ): Promise<PushSendResult>;
}

/**
 * The account a push to [target] is for, in the App's local account key
 * format, so the App keeps it only for that account.
 */
export function pushRecipientAccount(
  target: Pick<PushDeliveryTarget, "userId">
): PushRecipientAccount {
  return target.userId === null ? "guest" : `member:${target.userId}`;
}
