import type { LifePostUpsertRequest } from "@mbc/api-contracts";

import {
  clientRequest,
  type ClientRequest
} from "../../shared/idempotency/client_request.js";

/**
 * The request's id with the hash of the post it asks for, the way the post
 * is stored: times as instants, blank or absent optional values as null.
 */
export function lifePostClientRequest(
  clientRequestId: string,
  draft: LifePostUpsertRequest
): ClientRequest {
  return clientRequest(clientRequestId, {
    ...draft,
    startsAt: instant(draft.startsAt),
    endsAt: instant(draft.endsAt),
    imageMediaId: draft.imageMediaId ?? null,
    ctaLabel: draft.ctaLabel?.trim() || null,
    ctaUrl: draft.ctaUrl?.trim() || null,
    registrationCapacity: draft.registrationCapacity ?? null,
    registrationDeadline: instant(draft.registrationDeadline)
  });
}

function instant(value: string | null | undefined) {
  return value ? new Date(value).toISOString() : null;
}
