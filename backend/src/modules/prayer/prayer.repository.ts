import type {
  AdminPrayerRequest,
  AdminPrayerRequestListQuery,
  AdminPrayerRequestUpdateRequest,
  MemberPrayerRequestListQuery,
  MemberSharedPrayerRequestListQuery,
  PrayerRequest,
  PrayerRequestCreateRequest,
  PrayerRequestListQuery,
  PrayerStatus,
  PrayerRequestUpdateRequest
} from "@mbc/api-contracts";

import type { AuditLogBuilder } from "../audit/audit.repository.js";

export type PrayerRequestCreateRecord = PrayerRequestCreateRequest & {
  authorUserId?: string | null;
};

/** A moderated request as it was when the change locked it, and after. */
export type PrayerModerationChange = {
  before: AdminPrayerRequest;
  after: AdminPrayerRequest;
};

export interface PrayerRepository {
  listVisible(query: PrayerRequestListQuery): Promise<PrayerRequest[]>;
  listByAuthor(
    authorUserId: string,
    query: MemberPrayerRequestListQuery
  ): Promise<PrayerRequest[]>;
  listSharedForMember(
    query: MemberSharedPrayerRequestListQuery
  ): Promise<PrayerRequest[]>;
  listAdmin(query: AdminPrayerRequestListQuery): Promise<AdminPrayerRequest[]>;
  countAdminByStatus(status: PrayerStatus): Promise<number>;
  getById(id: string): Promise<AdminPrayerRequest | null>;
  // create, updateAdmin and delete record the row audit builds in the
  // change's transaction: the change and its audit commit or roll back
  // together.
  create(
    input: PrayerRequestCreateRecord,
    audit: AuditLogBuilder<AdminPrayerRequest>
  ): Promise<AdminPrayerRequest>;
  update(
    id: string,
    input: PrayerRequestUpdateRequest
  ): Promise<AdminPrayerRequest | null>;
  updateAdmin(
    id: string,
    input: AdminPrayerRequestUpdateRequest & {
      moderatedByAdminUserId?: string | null;
    },
    audit: AuditLogBuilder<PrayerModerationChange>
  ): Promise<AdminPrayerRequest | null>;
  // audit gets the request as it was deleted.
  delete(
    id: string,
    audit: AuditLogBuilder<AdminPrayerRequest>
  ): Promise<boolean>;
}
