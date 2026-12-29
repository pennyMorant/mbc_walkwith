import type { EventRegistration } from "@mbc/api-contracts";

import { csvCell } from "../../shared/csv.js";

export function eventRegistrationsToCsv(registrations: EventRegistration[]) {
  return [
    [
      "registrationId",
      "status",
      "attendeeName",
      "attendeeEmail",
      "partySize",
      "note",
      "checkedInAt",
      "checkInMethod",
      "checkedInByAdminUserId",
      "createdAt"
    ].join(","),
    ...registrations.map((registration) =>
      [
        registration.id,
        registration.status,
        registration.attendeeName,
        registration.attendeeEmail ?? "",
        registration.partySize,
        registration.note,
        registration.checkedInAt ?? "",
        registration.checkInMethod ?? "",
        registration.checkedInByAdminUserId ?? "",
        registration.createdAt
      ]
        .map(csvCell)
        .join(",")
    )
  ].join("\n");
}
