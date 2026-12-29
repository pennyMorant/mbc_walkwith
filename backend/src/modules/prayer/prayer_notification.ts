import type { PrayerRequest } from "@mbc/api-contracts";

import { prayerUpdatePublishedIntent } from "../notifications/notification_intents.js";

/**
 * Only public and members prayers are broadcast. Private and group prayers
 * never fall back to an all-member push.
 */
export function isBroadcastPrayerRequest<
  T extends Pick<PrayerRequest, "visibility">
>(prayerRequest: T): prayerRequest is T & {
  visibility: "public" | "members";
} {
  return (
    prayerRequest.visibility === "public" ||
    prayerRequest.visibility === "members"
  );
}

/**
 * Whether an approval asks for the prayer update push, decided from the
 * approved request. The approval's audit row records it, and the approval
 * queues the push in the same transaction on the same decision
 * (prayerApprovalIntent).
 */
export function prayerApprovalNotification(
  notifyApp: boolean,
  prayerRequest: Pick<PrayerRequest, "visibility">
) {
  if (!notifyApp) {
    return { requested: false };
  }
  if (!isBroadcastPrayerRequest(prayerRequest)) {
    return {
      requested: false,
      reason: "visibility_not_broadcastable",
      visibility: prayerRequest.visibility
    };
  }
  return { requested: true, type: "prayer_update_published" };
}

/**
 * The prayer update notification an approval queues: only when it asks for
 * the push and the approved request is broadcast.
 */
export function prayerApprovalIntent(
  notifyApp: boolean,
  prayerRequest: PrayerRequest
) {
  return notifyApp && isBroadcastPrayerRequest(prayerRequest)
    ? prayerUpdatePublishedIntent(prayerRequest)
    : null;
}
