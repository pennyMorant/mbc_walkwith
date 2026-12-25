import type {
  NewcomerCreateRequest,
  NewcomerFollowUpCreateRequest,
  NewcomerProfile,
  NewcomerSubmission
} from "@mbc/api-contracts";

import { clientRequest } from "../../shared/idempotency/client_request.js";
import {
  canonicalTime,
  keyedCreate
} from "../../shared/idempotency/keyed_create.js";
import type { NewcomerCreateRecord } from "./newcomer.repository.js";

/**
 * A guest's form as it is stored, with its submission id and the hash of
 * everything it asks for, the installation's external id included: the id
 * is unique among all guests, so the same id from another installation or
 * with other details is a conflict, not a retry.
 */
export function newcomerCreateRecord(
  input: NewcomerCreateRequest
): NewcomerCreateRecord {
  const { clientRequestId, ...requested } = input;
  const details = {
    externalUserId: requested.externalUserId?.trim() || null,
    displayName: requested.displayName.trim(),
    email: requested.email?.trim() || null,
    phone: requested.phone?.trim() || null,
    preferredLanguage: requested.preferredLanguage.trim(),
    source: requested.source.trim() || "app",
    interest: requested.interest.trim()
  };
  return {
    ...details,
    clientRequest: clientRequest(clientRequestId, details)
  };
}

export type NewcomerFollowUpCreateRecord = ReturnType<
  typeof newcomerFollowUpCreateRecord
>;

/**
 * An admin's follow-up as it is stored; its id is unique for the newcomer.
 * The hash covers what the form asks for, not who sent it.
 */
export function newcomerFollowUpCreateRecord(
  newcomerId: string,
  actor: { id: string; name: string } | null,
  input: NewcomerFollowUpCreateRequest
) {
  return {
    ...keyedCreate(input.clientRequestId, {
      note: input.note.trim(),
      status: input.status,
      plannedAt: canonicalTime(input.plannedAt),
      completedAt: canonicalTime(input.completedAt)
    }),
    newcomerId,
    authorAdminUserId: actor?.id ?? null,
    authorName: actor?.name ?? ""
  };
}

/**
 * The answer a guest gets: the profile's id, the name they gave, and its
 * status and time when it was made. A retry gets the first answer again,
 * never how staff have followed up since, so whoever holds a guest's
 * submission id and details learns nothing they did not send.
 */
export function newcomerSubmissionAsSent(
  newcomer: NewcomerProfile,
  record: NewcomerCreateRecord
): NewcomerSubmission {
  return {
    id: newcomer.id,
    displayName: record.displayName,
    status: "new",
    createdAt: newcomer.createdAt
  };
}
