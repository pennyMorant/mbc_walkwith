import type {
  GroupApplication,
  GroupApplicationListQuery,
  GroupApplicationRequest,
  GroupApplicationStatus,
  GroupAttendanceListQuery,
  GroupAttendanceRecord,
  GroupAttendanceUpsertRequest,
  GroupMaterialAssignment,
  GroupMaterialAssignmentListQuery,
  GroupMaterialAssignmentUpdateRequest,
  GroupMembership,
  GroupMembershipListQuery,
  GroupMembershipStatus,
  GroupMembershipUpdateRequest,
  MinistryGroup,
  MinistryGroupListQuery,
  MinistryGroupUpdateRequest
} from "@mbc/api-contracts";

import type { ClientRequestResult } from "../../shared/idempotency/client_request.js";
import type { ListPage } from "../../shared/pagination/list_cursor.js";
import type { AuditLogBuilder } from "../audit/audit.repository.js";
import type {
  GroupCreateRecord,
  GroupMaterialCreateRecord
} from "./group_client_request.js";

/**
 * Every change records the row audit builds from its result in the change's
 * transaction: the change and its audit commit or roll back together. An
 * approval and a membership change also write the member profile's group
 * projection in it. A create first looks, under a lock on its submission's id,
 * for the record an earlier submission with the id made (a material's in its
 * group), and returns that as it is now with that submission's hash, checking,
 * writing and auditing nothing.
 */
export interface GroupRepository {
  list(query: MinistryGroupListQuery): Promise<ListPage<MinistryGroup>>;
  listForPublic(query: MinistryGroupListQuery): Promise<ListPage<MinistryGroup>>;
  listForMember(
    query: MinistryGroupListQuery,
    userId: string
  ): Promise<ListPage<MinistryGroup>>;
  listMine(userId: string): Promise<MinistryGroup[]>;
  getById(id: string): Promise<MinistryGroup | null>;
  getByIdForPublic(id: string): Promise<MinistryGroup | null>;
  getByIdForMember(id: string, userId: string): Promise<MinistryGroup | null>;
  create(
    input: GroupCreateRecord,
    audit: AuditLogBuilder<MinistryGroup>
  ): Promise<ClientRequestResult<MinistryGroup>>;
  update(
    id: string,
    input: MinistryGroupUpdateRequest,
    validate: GroupUpdateValidator,
    audit: AuditLogBuilder<GroupUpdateAttempt>
  ): Promise<MinistryGroup | null>;
  listApplications(
    groupId: string,
    query: GroupApplicationListQuery
  ): Promise<ListPage<GroupApplication>>;
  getApplicationById(
    groupId: string,
    applicationId: string
  ): Promise<GroupApplication | null>;
  submitApplication(
    input: GroupApplicationCreateInput,
    decide: GroupApplicationSubmissionDecision,
    audit: AuditLogBuilder<GroupApplicationAttempt>
  ): Promise<GroupApplicationAttempt | null>;
  transitionApplication(
    input: GroupApplicationTransitionInput,
    decide: GroupApplicationTransitionDecision,
    audit: AuditLogBuilder<GroupApplicationTransitionAttempt>
  ): Promise<GroupApplicationTransitionAttempt | null>;
  getMembershipStatus(
    groupId: string,
    userId: string
  ): Promise<GroupMembershipStatus | null>;
  countActiveMembers(groupId: string): Promise<number>;
  listMemberships(
    groupId: string,
    query: GroupMembershipListQuery
  ): Promise<ListPage<GroupMembership>>;
  transitionMembership(
    groupId: string,
    userId: string,
    input: GroupMembershipUpdateRequest,
    decide: GroupMembershipTransitionDecision,
    audit: AuditLogBuilder<GroupMembershipTransitionAttempt>
  ): Promise<GroupMembershipTransitionAttempt | null>;
  listMaterialAssignments(
    groupId: string,
    query: GroupMaterialAssignmentListQuery
  ): Promise<ListPage<GroupMaterialAssignment>>;
  getMaterialAssignment(
    groupId: string,
    assignmentId: string
  ): Promise<GroupMaterialAssignment | null>;
  /** requireAllowed throws to refuse a new material; a retry is not asked. */
  createMaterialAssignment(
    groupId: string,
    input: GroupMaterialCreateRecord,
    requireAllowed: () => void,
    audit: AuditLogBuilder<GroupMaterialAssignment>
  ): Promise<ClientRequestResult<GroupMaterialAssignment>>;
  updateMaterialAssignment(
    groupId: string,
    assignmentId: string,
    input: GroupMaterialAssignmentUpdateRequest,
    audit: AuditLogBuilder<GroupMaterialAssignment>
  ): Promise<GroupMaterialAssignment | null>;
  listAttendanceRecords(
    groupId: string,
    query: GroupAttendanceListQuery
  ): Promise<ListPage<GroupAttendanceRecord>>;
  upsertAttendanceRecord(
    groupId: string,
    input: GroupAttendanceUpsertInput,
    audit: AuditLogBuilder<GroupAttendanceRecord>
  ): Promise<GroupAttendanceRecord | null>;
}

export type GroupAttendanceUpsertInput = GroupAttendanceUpsertRequest & {
  memberDisplayName: string;
};

export type GroupApplicationCreateInput = GroupApplicationRequest & {
  groupId: string;
  userId: string;
  memberDisplayName: string;
  memberEmail: string;
};

export type GroupUpdateContext = {
  group: MinistryGroup;
  activeMemberCount: number;
};

export type GroupUpdateValidator = (context: GroupUpdateContext) => void;

export type GroupUpdateAttempt = {
  before: MinistryGroup;
  after: MinistryGroup;
};

export type GroupApplicationSubmissionContext = {
  groupStatus: MinistryGroup["status"];
  visibility: MinistryGroup["visibility"];
  capacity: number | null;
  activeMemberCount: number;
  membershipStatus: GroupMembershipStatus | null;
};

export type GroupApplicationSubmissionDecision = (
  context: GroupApplicationSubmissionContext
) => void;

export type GroupApplicationAttempt = {
  application: GroupApplication;
  created: boolean;
};

export type GroupApplicationTransitionInput = {
  groupId: string;
  applicationId: string;
  status: Exclude<GroupApplicationStatus, "submitted">;
  expectedUserId?: string;
};

export type GroupApplicationTransitionContext = {
  groupStatus: MinistryGroup["status"];
  capacity: number | null;
  activeMemberCount: number;
  currentStatus: GroupApplicationStatus;
  nextStatus: Exclude<GroupApplicationStatus, "submitted">;
  userId: string;
  // Whether the applicant still has a member profile to project onto.
  memberExists: boolean;
  /** The applicant's membership in the group, which staff may have made. */
  membershipStatus: GroupMembershipStatus | null;
};

export type GroupApplicationTransitionDecision = (
  context: GroupApplicationTransitionContext
) => void;

export type GroupApplicationTransitionAttempt = {
  application: GroupApplication;
  changed: boolean;
};

export type GroupMembershipTransitionContext = {
  groupStatus: MinistryGroup["status"];
  capacity: number | null;
  activeMemberCount: number;
  currentStatus: GroupMembershipStatus;
  nextStatus: GroupMembershipStatus;
  memberExists: boolean;
};

export type GroupMembershipTransitionDecision = (
  context: GroupMembershipTransitionContext
) => void;

export type GroupMembershipTransitionAttempt = {
  membership: GroupMembership;
  previousStatus: GroupMembershipStatus;
  changed: boolean;
};
