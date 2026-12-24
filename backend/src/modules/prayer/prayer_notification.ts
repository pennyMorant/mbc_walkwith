import type { PrayerRequest } from "@mbc/api-contracts";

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
 * approved request. The approval's audit row records it; the route sends the
 * push after the approval committed, on the same decision.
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
