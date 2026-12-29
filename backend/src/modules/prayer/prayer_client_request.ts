import type {
  AdminPrayerRequest,
  PrayerRequestCreateRequest
} from "@mbc/api-contracts";

import { clientRequest } from "../../shared/idempotency/client_request.js";
import type { PrayerRequestCreateRecord } from "./prayer.repository.js";

/**
 * The request a submitter (null for a guest) sends, as it is stored, with
 * its submission id and the hash of what it asks for. The submitter is not
 * in the hash: the id is unique per member, and once among guests.
 */
export function prayerRequestCreateRecord(
  input: PrayerRequestCreateRequest,
  authorUserId: string | null
): PrayerRequestCreateRecord {
  const { clientRequestId, ...requested } = input;
  const visibility = requested.visibility ?? "private";
  const details = {
    title: requested.title,
    body: requested.body,
    visibility,
    groupId: visibility === "group" ? requested.groupId ?? null : null,
    submitterName: requested.submitterName ?? "",
    submitterEmail: requested.submitterEmail ?? null
  };
  return {
    ...details,
    authorUserId,
    clientRequest: clientRequest(clientRequestId, details)
  };
}

/**
 * The answer the first submission got, for a retry of it: what it sent,
 * with the id and time of the request it made, still pending. A retry never
 * shows how the request was moderated since, so whoever holds a guest's
 * submission id and text learns nothing they did not send.
 */
export function prayerRequestAsSubmitted(
  earlier: AdminPrayerRequest,
  record: PrayerRequestCreateRecord
): AdminPrayerRequest {
  return {
    id: earlier.id,
    authorUserId: record.authorUserId,
    title: record.title,
    body: record.body,
    visibility: record.visibility,
    groupId: record.groupId,
    status: "pending",
    submitterName: record.submitterName,
    submitterEmail: record.submitterEmail,
    moderationNote: "",
    moderatedAt: null,
    moderatedByAdminUserId: null,
    createdAt: earlier.createdAt,
    updatedAt: earlier.createdAt
  };
}
