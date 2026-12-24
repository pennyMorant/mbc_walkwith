import type { EventRegistrationAdminCreateRequest } from "@mbc/api-contracts";

import { clientRequest } from "../../shared/idempotency/client_request.js";
import type { EventRegistrationClientRequest } from "./event_registration.repository.js";

/** What an admin's offline registration request asks for, as it is stored. */
export type AdminRegistrationDetails = {
  attendeeName: string;
  attendeeEmail: string | null;
  partySize: number;
  note: string;
};

export function adminRegistrationDetails(
  input: EventRegistrationAdminCreateRequest
): AdminRegistrationDetails {
  return {
    attendeeName: input.attendeeName.trim(),
    attendeeEmail: input.attendeeEmail?.trim() || null,
    partySize: input.partySize,
    note: input.note?.trim() ?? ""
  };
}

/**
 * The request's id with the hash of the details it asks for. A request with
 * an id already used is a retry of that submission only when it asks for the
 * same details. The hash, not the registration, records them: an admin may
 * have changed the registration since it was created.
 */
export function adminRegistrationClientRequest(
  clientRequestId: string,
  details: AdminRegistrationDetails
): EventRegistrationClientRequest {
  return clientRequest(clientRequestId, details);
}
