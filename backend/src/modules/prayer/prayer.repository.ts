import type {
  AdminPrayerRequest,
  AdminPrayerRequestListQuery,
  AdminPrayerRequestUpdateRequest,
  MemberPrayerRequestListQuery,
  MemberSharedPrayerRequestListQuery,
  PrayerRequest,
  PrayerRequestCreateRequest,
  PrayerRequestListQuery,
  PrayerStatus
} from "@mbc/api-contracts";

import type {
  ClientRequest,
  ClientRequestResult
} from "../../shared/idempotency/client_request.js";
import type { ListPage } from "../../shared/pagination/list_cursor.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import type { NotificationIntentBuilder } from "../notifications/notification_outbox.js";

/**
 * A new request as it is stored: the submitter (null for a guest), what
 * they asked for with the defaults applied, and the submission's id with
 * its hash.
 */
export type PrayerRequestCreateRecord = {
  authorUserId: string | null;
  title: string;
  body: string;
  visibility: PrayerRequestCreateRequest["visibility"];
  groupId: string | null;
  submitterName: string;
  submitterEmail: string | null;
  clientRequest: ClientRequest;
};

/** A moderated request as it was when the change locked it, and after. */
export type PrayerModerationChange = {
  before: AdminPrayerRequest;
  after: AdminPrayerRequest;
};

export interface PrayerRepository {
  listVisible(query: PrayerRequestListQuery): Promise<ListPage<PrayerRequest>>;
  listByAuthor(
    authorUserId: string,
    query: MemberPrayerRequestListQuery
  ): Promise<ListPage<PrayerRequest>>;
  listSharedForMember(
    query: MemberSharedPrayerRequestListQuery
  ): Promise<ListPage<PrayerRequest>>;
  listAdmin(query: AdminPrayerRequestListQuery): Promise<ListPage<AdminPrayerRequest>>;
  countAdminByStatus(status: PrayerStatus): Promise<number>;
  getById(id: string): Promise<AdminPrayerRequest | null>;
  // create, updateAdmin and delete record the row audit builds in the
  // change's transaction: the change and its audit commit or roll back
  // together. updateAdmin also queues the notification notify builds in that
  // transaction (the notification outbox). create first looks, under a lock
  // on the submission id, for the request the submitter's earlier
  // submission with that id made, and returns it with that submission's
  // hash, writing and auditing nothing: two at once make one row.
  create(
    input: PrayerRequestCreateRecord,
    audit: AuditLogBuilder<AdminPrayerRequest>
  ): Promise<ClientRequestResult<AdminPrayerRequest>>;
  updateAdmin(
    id: string,
    input: AdminPrayerRequestUpdateRequest & {
      moderatedByAdminUserId?: string | null;
    },
    audit: AuditLogBuilder<PrayerModerationChange>,
    notify?: NotificationIntentBuilder<PrayerModerationChange>
  ): Promise<AdminPrayerRequest | null>;
  // audit gets the request as it was deleted.
  delete(
    id: string,
    audit: AuditLogBuilder<AdminPrayerRequest>
  ): Promise<boolean>;
}
