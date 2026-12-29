import type { MemberProfile } from "@mbc/api-contracts";

import type { AuditLogInput } from "../audit/audit.repository.js";
import type { MemberIdentityCreation } from "./auth/member-auth.repository.js";
import type { MemberUpdateAttempt } from "./member.repository.js";

/**
 * The audit row for an admin's member create; written in the create's
 * transaction. Contact details are recorded as present or not, never their
 * text.
 */
export function memberCreateAudit(
  actorAdminUserId: string | null,
  member: MemberProfile
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action: "member.create",
    resourceType: "member",
    resourceId: member.id,
    afterJson: adminMemberSnapshot(member)
  };
}

/**
 * The audit row for an admin's member update, a status change included:
 * the member as the update's transaction found it and as it left it.
 */
export function memberUpdateAudit(
  actorAdminUserId: string | null,
  { before, after }: MemberUpdateAttempt
): AuditLogInput {
  return {
    actorUserId: actorAdminUserId,
    action: "member.update",
    resourceType: "member",
    resourceId: after.id,
    beforeJson: adminMemberSnapshot(before),
    afterJson: adminMemberSnapshot(after)
  };
}

/**
 * The audit row for a member's update of their own profile. Address,
 * emergency contact and years are recorded as present or not, never their
 * values.
 */
export function memberSelfUpdateAudit({
  before,
  after
}: MemberUpdateAttempt): AuditLogInput {
  return {
    actorUserId: after.id,
    action: "member.profile.self_update",
    resourceType: "member",
    resourceId: after.id,
    beforeJson: selfProfileSnapshot(before),
    afterJson: selfProfileSnapshot(after)
  };
}

/**
 * The audit row for an external identity's first sign-in, which links the
 * identity to a member or creates the member with it; written in the
 * identity's transaction. It records the member, the provider, whether the
 * member was created and whether a password was cleared, not the email or the
 * provider subject.
 */
export function memberIdentityAudit({
  memberId,
  provider,
  memberCreated,
  passwordCleared
}: MemberIdentityCreation): AuditLogInput {
  return {
    actorUserId: memberId,
    action: memberCreated
      ? "member.identity.create_with_member"
      : "member.identity.link",
    resourceType: "member_external_identity",
    resourceId: `${memberId}:${provider}`,
    afterJson: { provider, memberCreated, passwordCleared }
  };
}

function adminMemberSnapshot(member: MemberProfile) {
  return {
    id: member.id,
    status: member.status,
    roles: member.roles,
    appLocale: member.appLocale,
    fellowshipGroupId: member.fellowshipGroupId,
    hasPhone: Boolean(member.phone),
    hasEmail: Boolean(member.email)
  };
}

function selfProfileSnapshot(member: MemberProfile) {
  return {
    id: member.id,
    status: member.status,
    roles: member.roles,
    appLocale: member.appLocale,
    fellowshipGroupId: member.fellowshipGroupId,
    hasPhone: Boolean(member.phone),
    hasAddress: Boolean(member.address),
    hasEmergencyContact: Boolean(
      member.emergencyContactName || member.emergencyContactPhone
    ),
    hasFaithStartYear: member.faithStartYear !== null,
    hasBaptizedYear: member.baptizedYear !== null,
    hasJoinedChurchAt: member.joinedChurchAt !== null
  };
}
