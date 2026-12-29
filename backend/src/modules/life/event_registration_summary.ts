import type {
  EventRegistration,
  EventRegistrationUpdateRequest,
  LifePost
} from "@mbc/api-contracts";

import type { EventRegistrationStore } from "./event_registration.repository.js";

/**
 * The post with its registration summary: the active party count read from
 * store (inside a registration lock, the lock's own), and the member's
 * registration as given.
 */
export async function withEventRegistrationSummary<T extends LifePost>(
  store: Pick<EventRegistrationStore, "countActiveRegistrationPartySize">,
  post: T,
  myRegistration: EventRegistration | null
): Promise<T> {
  const registeredCount = post.registrationEnabled
    ? await store.countActiveRegistrationPartySize(post.id)
    : 0;
  return {
    ...post,
    registrationSummary: eventRegistrationSummary(
      post,
      registeredCount,
      myRegistration
    )
  };
}

function eventRegistrationSummary(
  post: LifePost,
  registeredCount: number,
  myRegistration: EventRegistration | null
): LifePost["registrationSummary"] {
  return {
    enabled: post.registrationEnabled,
    capacity: post.registrationCapacity,
    registeredCount,
    remainingCount:
      post.registrationCapacity === null
        ? null
        : Math.max(post.registrationCapacity - registeredCount, 0),
    deadline: post.registrationDeadline,
    allowCancellation: post.registrationAllowCancellation,
    maxPartySize: post.registrationMaxPartySize,
    myRegistrationStatus: myRegistration?.status ?? null,
    myPartySize: myRegistration?.partySize ?? null,
    myNote: myRegistration?.note ?? null,
    myCheckedInAt: myRegistration?.checkedInAt ?? null,
    myCheckInMethod: myRegistration?.checkInMethod ?? null
  };
}

export function eventRegistrationAttendancePatch(
  input: EventRegistrationUpdateRequest,
  existing: EventRegistration,
  actorAdminUserId: string | null
) {
  if (input.status === "checked_in" && existing.status !== "checked_in") {
    return {
      ...input,
      checkedInAt: new Date().toISOString(),
      checkInMethod: "admin_manual" as const,
      checkedInByAdminUserId: actorAdminUserId
    };
  }
  if (input.status && input.status !== "checked_in") {
    return {
      ...input,
      checkedInAt: null,
      checkInMethod: null,
      checkedInByAdminUserId: null
    };
  }
  return input;
}
