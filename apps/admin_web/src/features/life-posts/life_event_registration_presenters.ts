import type { EventRegistrationStatus } from "@mbc/api-contracts";

import type { AdminStatusTone } from "@/core/ui/AdminStatusBadge.vue";

export const eventRegistrationPageSize = 25;

export function eventRegistrationPageCount(total: number) {
  return Math.max(1, Math.ceil(total / eventRegistrationPageSize));
}

export function eventRegistrationCountLabel(
  total: number,
  t: (key: string) => string
) {
  return `${total} ${t(total === 1 ? "Registration" : "Registrations")}`;
}

/** A registration's status badge: checked in reads as done, absent as a gap. */
export function eventRegistrationStatusTone(
  status: EventRegistrationStatus
): AdminStatusTone {
  const tones: Record<EventRegistrationStatus, AdminStatusTone> = {
    confirmed: "accent",
    checked_in: "success",
    cancelled: "neutral",
    absent: "warning"
  };
  return tones[status];
}
