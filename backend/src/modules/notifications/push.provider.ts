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

/**
 * A device to send a push to, with its member's inbox item for the push:
 * null for a guest device and for a member without an inbox item.
 */
export type PushSendTarget = PushDeliveryTarget & {
  inboxItemId: string | null;
};

export interface PushProvider {
  /**
   * Sends [message] to each target's device, naming the target's account
   * and, for a member, the member's inbox item.
   */
  sendToDevices(
    targets: PushSendTarget[],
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
